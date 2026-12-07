'use client'

import { useMemo, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import type { MemberRole, OfferingType, OrderStatus } from '@prisma/client'
import { Plus, Search, ShoppingBag, Truck, X } from 'lucide-react'
import {
  NEXT_ORDER_STATUS,
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  type SerializedOrder,
} from '@/lib/orders/orders'
import { formatContactHandle } from '@/lib/meta/parse'

interface MemberOption {
  id: string
  role: MemberRole
  name: string
}

interface ContactOption {
  id: string
  name: string | null
  phone: string
  companyName: string | null
  address: string | null
}

interface OfferingOption {
  id: string
  name: string
  price: number
  type: OfferingType
}

interface OrdersClientProps {
  currency: string
  timezone: string
  role: MemberRole
  canCreate: boolean
  canEdit: boolean
  initialOrders: SerializedOrder[]
  members: MemberOption[]
  contacts: ContactOption[]
  offerings: OfferingOption[]
}

interface DraftLine {
  offeringId: string
  quantity: number
}

const ORDER_STATUS_COLORS: Record<OrderStatus, string> = {
  NUEVO: '#eba463',
  CONFIRMADO: '#b9a4ff',
  EN_RUTA: '#ffd36b',
  ENTREGADO: '#5eead4',
  PAGADO: '#d4ff3a',
  CANCELADO: '#ff5fa2',
}

const INPUT_CLASS =
  'min-h-11 w-full rounded-[16px] border border-line bg-raised px-3.5 py-2 text-base text-foreground placeholder:text-muted focus:border-accent focus:outline-none sm:text-sm'

function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(amount)
  } catch {
    return `$${amount.toFixed(2)} ${currency}`
  }
}

function formatDateTime(iso: string, timezone: string): string {
  try {
    return new Intl.DateTimeFormat('es-MX', {
      timeZone: timezone,
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso))
  } catch {
    return new Date(iso).toLocaleString('es-MX')
  }
}

export function OrdersClient({
  currency,
  timezone,
  role,
  canCreate,
  canEdit,
  initialOrders,
  members,
  contacts,
  offerings,
}: OrdersClientProps) {
  const isOperator = role === 'OPERATOR'
  const [orders, setOrders] = useState<SerializedOrder[]>(initialOrders)
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'TODOS'>('TODOS')
  const [search, setSearch] = useState('')
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)

  const [showCreate, setShowCreate] = useState(false)
  const [contactId, setContactId] = useState(contacts[0]?.id ?? '')
  const [lines, setLines] = useState<DraftLine[]>(() =>
    offerings[0] ? [{ offeringId: offerings[0].id, quantity: 1 }] : []
  )
  const [assignedToId, setAssignedToId] = useState('')
  const [address, setAddress] = useState(contacts[0]?.address ?? '')
  const [reference, setReference] = useState('')
  const [commission, setCommission] = useState('')
  const [notes, setNotes] = useState('')
  const [submittingCreate, setSubmittingCreate] = useState(false)

  const [editingId, setEditingId] = useState<string | null>(null)
  const [editStatus, setEditStatus] = useState<OrderStatus>('NUEVO')
  const [editAssignedToId, setEditAssignedToId] = useState('')
  const [editAddress, setEditAddress] = useState('')
  const [editReference, setEditReference] = useState('')
  const [editCommission, setEditCommission] = useState('')
  const [editNotes, setEditNotes] = useState('')
  const [savingOrderId, setSavingOrderId] = useState<string | null>(null)

  const offeringMap = useMemo(
    () => new Map(offerings.map((item) => [item.id, item])),
    [offerings]
  )

  const countsByStatus = useMemo(() => {
    const counts: Record<OrderStatus, number> = {
      NUEVO: 0,
      CONFIRMADO: 0,
      EN_RUTA: 0,
      ENTREGADO: 0,
      PAGADO: 0,
      CANCELADO: 0,
    }
    for (const order of orders) {
      counts[order.status] += 1
    }
    return counts
  }, [orders])

  const filteredOrders = useMemo(() => {
    const term = search.trim().toLowerCase()
    return orders.filter((order) => {
      if (statusFilter !== 'TODOS' && order.status !== statusFilter) return false
      if (!term) return true
      const haystack = [
        order.contact.name ?? '',
        order.contact.phone,
        order.contact.companyName ?? '',
        order.assignedTo?.name ?? '',
        order.deliveryInfo.address,
        order.notes ?? '',
        ...order.items.map((i) => i.name),
      ]
        .join(' ')
        .toLowerCase()
      return haystack.includes(term)
    })
  }, [orders, statusFilter, search])

  const estimatedTotal = useMemo(() => {
    let cents = 0
    for (const line of lines) {
      const offering = offeringMap.get(line.offeringId)
      if (!offering) continue
      const qty = Math.max(1, Math.floor(line.quantity || 1))
      cents += Math.round(offering.price * 100) * qty
    }
    return cents / 100
  }, [lines, offeringMap])

  function handleSelectContact(nextId: string) {
    setContactId(nextId)
    const found = contacts.find((c) => c.id === nextId)
    if (found?.address && !address.trim()) {
      setAddress(found.address)
    }
  }

  function addLine() {
    if (offerings.length === 0) return
    setLines((prev) => [...prev, { offeringId: offerings[0].id, quantity: 1 }])
  }

  function updateLine(index: number, patch: Partial<DraftLine>) {
    setLines((prev) => prev.map((line, i) => (i === index ? { ...line, ...patch } : line)))
  }

  function removeLine(index: number) {
    setLines((prev) => prev.filter((_, i) => i !== index))
  }

  async function handleCreateSubmit(event: React.FormEvent) {
    event.preventDefault()
    setFeedback(null)

    if (!contactId) {
      setFeedback({ kind: 'error', text: 'Elige un contacto para el pedido.' })
      return
    }
    if (lines.length === 0) {
      setFeedback({ kind: 'error', text: 'Agrega al menos un producto del catálogo.' })
      return
    }

    setSubmittingCreate(true)
    try {
      const payload = {
        contactId,
        items: lines.map((line) => ({
          offeringId: line.offeringId,
          quantity: Number(line.quantity) || 1,
        })),
        assignedToId: assignedToId || null,
        deliveryInfo: {
          address: address.trim(),
          reference: reference.trim(),
        },
        commission: commission.trim() === '' ? null : Number(commission),
        notes: notes.trim() || null,
      }

      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = (await res.json().catch(() => null)) as
        | { ok: boolean; order?: SerializedOrder; error?: string }
        | null

      if (!res.ok || !json?.ok || !json.order) {
        setFeedback({ kind: 'error', text: json?.error || 'No se pudo crear el pedido.' })
        return
      }

      setOrders((prev) => [json.order!, ...prev])
      setShowCreate(false)
      setAssignedToId('')
      setReference('')
      setCommission('')
      setNotes('')
      setLines(offerings[0] ? [{ offeringId: offerings[0].id, quantity: 1 }] : [])
      setFeedback({ kind: 'ok', text: 'Pedido creado y total calculado con el catálogo.' })
    } catch {
      setFeedback({ kind: 'error', text: 'No se pudo conectar para guardar el pedido.' })
    } finally {
      setSubmittingCreate(false)
    }
  }

  function openEdit(order: SerializedOrder) {
    setEditingId(order.id)
    setEditStatus(order.status)
    setEditAssignedToId(order.assignedToId ?? '')
    setEditAddress(order.deliveryInfo.address)
    setEditReference(order.deliveryInfo.reference)
    setEditCommission(order.commission !== null ? String(order.commission) : '')
    setEditNotes(order.notes ?? '')
    setFeedback(null)
  }

  async function patchOrder(orderId: string, payload: Record<string, unknown>, successText: string) {
    setFeedback(null)
    setSavingOrderId(orderId)
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = (await res.json().catch(() => null)) as
        | { ok: boolean; order?: SerializedOrder; error?: string }
        | null

      if (!res.ok || !json?.ok || !json.order) {
        setFeedback({ kind: 'error', text: json?.error || 'No se pudo actualizar el pedido.' })
        return false
      }

      setOrders((prev) => prev.map((o) => (o.id === orderId ? json.order! : o)))
      setFeedback({ kind: 'ok', text: successText })
      return true
    } catch {
      setFeedback({ kind: 'error', text: 'No se pudo conectar para guardar el cambio.' })
      return false
    } finally {
      setSavingOrderId(null)
    }
  }

  async function handleSaveEdit(orderId: string) {
    const payload: Record<string, unknown> = {
      status: editStatus,
      deliveryInfo: {
        address: editAddress.trim(),
        reference: editReference.trim(),
      },
      notes: editNotes.trim() || null,
    }
    if (!isOperator) {
      payload.assignedToId = editAssignedToId || null
      payload.commission = editCommission.trim() === '' ? null : Number(editCommission)
    }

    const ok = await patchOrder(orderId, payload, 'Cambios guardados en el pedido.')
    if (ok) {
      setEditingId(null)
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm text-muted">Entregas y cobros</p>
          <h1 className="font-display text-[32px] font-extrabold leading-tight tracking-[-0.035em] text-foreground sm:text-[38px]">
            Pedidos
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            {isOperator
              ? 'Aquí ves únicamente los pedidos que tienes asignados para entregar y cobrar.'
              : 'Registra pedidos desde tu catálogo, asigna repartidores y controla cada entrega hasta el cobro.'}
          </p>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={() => {
              setShowCreate((v) => !v)
              setFeedback(null)
            }}
            className={
              showCreate
                ? 'bz-press inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full border border-line bg-raised px-5 text-sm font-bold text-foreground'
                : 'bz-press inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-foreground px-6 text-sm font-extrabold text-background'
            }
          >
            {showCreate ? <X className="size-4" aria-hidden /> : <Plus className="size-4" aria-hidden />}
            {showCreate ? 'Cerrar formulario' : 'Nuevo pedido'}
          </button>
        )}
      </header>

      {feedback && (
        <div
          role="status"
          className="bz-tint rounded-[20px] px-4 py-3 text-sm font-semibold"
          style={
            {
              '--c': feedback.kind === 'ok' ? '#5eead4' : '#ff5fa2',
            } as CSSProperties
          }
        >
          {feedback.text}
        </div>
      )}

      {showCreate && canCreate && (
        <section className="bz-enter rounded-[28px] border border-line bg-surface/90 p-[18px] sm:p-6">
          <h2 className="font-display text-2xl font-extrabold text-foreground">Crear nuevo pedido</h2>
          <p className="mt-1 text-sm text-muted">
            El total se calcula automáticamente en el servidor usando los precios actuales de tu catálogo.
          </p>

          {contacts.length === 0 || offerings.length === 0 ? (
            <div className="mt-5 rounded-[22px] border border-dashed border-line bg-raised/50 px-6 py-10 text-center">
              <p className="font-display text-lg font-bold text-foreground">
                Necesitas contactos y productos activos
              </p>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-muted">
                {contacts.length === 0
                  ? 'Primero registra al menos un cliente en Contactos para poder asignarle un pedido.'
                  : 'Primero agrega al menos un producto o servicio activo en tu Catálogo.'}
              </p>
              <Link
                href={contacts.length === 0 ? '/dashboard/contactos' : '/dashboard/catalogo'}
                className="bz-press mt-5 inline-flex min-h-12 items-center justify-center rounded-full bg-foreground px-6 text-sm font-extrabold text-background"
              >
                {contacts.length === 0 ? 'Ir a Contactos' : 'Ir a Catálogo'}
              </Link>
            </div>
          ) : (
            <form onSubmit={handleCreateSubmit} className="mt-5 space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block space-y-1.5">
                  <span className="block text-sm font-bold text-foreground">Cliente</span>
                  <select
                    value={contactId}
                    onChange={(e) => handleSelectContact(e.target.value)}
                    required
                    className={INPUT_CLASS}
                  >
                    {contacts.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name || c.companyName || formatContactHandle(c.phone)} ({formatContactHandle(c.phone)})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="block text-sm font-bold text-foreground">Repartidor o responsable</span>
                  <select
                    value={assignedToId}
                    onChange={(e) => setAssignedToId(e.target.value)}
                    className={INPUT_CLASS}
                  >
                    <option value="">Sin asignar</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                  <span className="block text-xs text-muted">Opcional. Puedes asignarlo después.</span>
                </label>
              </div>

              <div className="space-y-3 rounded-[22px] border border-line bg-raised p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-base font-extrabold text-foreground">
                    Productos del catálogo
                  </h3>
                  <button
                    type="button"
                    onClick={addLine}
                    className="bz-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-line bg-surface px-4 text-xs font-bold text-foreground"
                  >
                    <Plus className="size-3.5" aria-hidden />
                    Agregar otro producto
                  </button>
                </div>

                <div className="space-y-3">
                  {lines.map((line, index) => {
                    const selected = offeringMap.get(line.offeringId)
                    const lineSubtotal = selected
                      ? (Math.round(selected.price * 100) * Math.max(1, line.quantity)) / 100
                      : 0

                    return (
                      <div
                        key={index}
                        className="grid grid-cols-1 gap-3 rounded-[18px] border border-line bg-surface p-3.5 sm:grid-cols-12 sm:items-end"
                      >
                        <label className="block space-y-1 sm:col-span-6">
                          <span className="block text-xs font-bold text-muted">Producto o servicio</span>
                          <select
                            value={line.offeringId}
                            onChange={(e) => updateLine(index, { offeringId: e.target.value })}
                            className={INPUT_CLASS}
                          >
                            {offerings.map((o) => (
                              <option key={o.id} value={o.id}>
                                {o.name} — {formatMoney(o.price, currency)}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="block space-y-1 sm:col-span-2">
                          <span className="block text-xs font-bold text-muted">Cantidad</span>
                          <input
                            type="number"
                            min={1}
                            max={10000}
                            value={line.quantity}
                            onChange={(e) =>
                              updateLine(index, {
                                quantity: Math.max(1, Number.parseInt(e.target.value || '1', 10)),
                              })
                            }
                            className={INPUT_CLASS}
                          />
                        </label>

                        <div className="flex items-center justify-between gap-2 sm:col-span-4 sm:justify-end">
                          <span className="font-display text-base font-extrabold tabular-nums text-foreground">
                            {formatMoney(lineSubtotal, currency)}
                          </span>
                          {lines.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeLine(index)}
                              className="bz-tint bz-press inline-flex min-h-11 cursor-pointer items-center rounded-full px-3.5 text-xs font-bold"
                              style={{ '--c': '#ff5fa2' } as CSSProperties}
                            >
                              Quitar
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                  <span className="text-sm text-muted">Total calculado con el catálogo</span>
                  <span className="font-display text-2xl font-extrabold tabular-nums text-accent">
                    {formatMoney(estimatedTotal, currency)}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block space-y-1.5">
                  <span className="block text-sm font-bold text-foreground">Dirección de entrega</span>
                  <input
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Calle, número, colonia y ciudad"
                    className={INPUT_CLASS}
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="block text-sm font-bold text-foreground">
                    Referencia o horario de entrega
                  </span>
                  <input
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    placeholder="Entre calles, fachada o ventana de horario"
                    className={INPUT_CLASS}
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="block text-sm font-bold text-foreground">
                    Comisión ({currency})
                  </span>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={commission}
                    onChange={(e) => setCommission(e.target.value)}
                    placeholder="0.00"
                    className={INPUT_CLASS}
                  />
                  <span className="block text-xs text-muted">
                    Opcional. Se suma al reporte de comisiones del equipo.
                  </span>
                </label>

                <label className="block space-y-1.5">
                  <span className="block text-sm font-bold text-foreground">Notas del pedido</span>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Indicaciones especiales, forma de pago o detalles de entrega"
                    className={`${INPUT_CLASS} min-h-24`}
                  />
                </label>
              </div>

              <div className="flex flex-wrap justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="bz-press inline-flex min-h-12 cursor-pointer items-center rounded-full border border-line bg-raised px-5 text-sm font-bold text-foreground"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submittingCreate}
                  className="bz-press inline-flex min-h-12 cursor-pointer items-center rounded-full bg-foreground px-6 text-sm font-extrabold text-background disabled:opacity-40"
                >
                  {submittingCreate ? 'Guardando pedido...' : 'Guardar pedido'}
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* Filtros por estado y buscador */}
      <section className="space-y-4 rounded-[28px] border border-line bg-surface/90 p-[18px]">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setStatusFilter('TODOS')}
            className={`bz-press inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-4 text-xs font-bold transition-colors ${
              statusFilter === 'TODOS'
                ? 'bg-foreground text-background'
                : 'border border-line bg-raised text-muted hover:text-foreground'
            }`}
          >
            <span>Todos</span>
            <span className="opacity-75">({orders.length})</span>
          </button>

          {ORDER_STATUSES.map((st) => {
            const active = statusFilter === st
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`bz-press inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-4 text-xs font-bold transition-colors ${
                  active
                    ? 'bg-foreground text-background'
                    : 'border border-line bg-raised text-muted hover:text-foreground'
                }`}
              >
                <span>{ORDER_STATUS_LABELS[st]}</span>
                <span className="opacity-75">({countsByStatus[st]})</span>
              </button>
            )
          })}
        </div>

        <div className="relative">
          <Search
            className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted"
            aria-hidden
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Busca por cliente, teléfono, producto, repartidor o dirección..."
            aria-label="Buscar pedido"
            className="min-h-12 w-full rounded-full border border-line bg-raised pl-11 pr-4 text-sm text-foreground placeholder:text-muted focus:border-accent focus:outline-none"
          />
        </div>
      </section>

      {/* Lista de pedidos */}
      {filteredOrders.length === 0 ? (
        <section className="bz-enter rounded-[28px] border border-dashed border-line bg-surface/90 px-6 py-12 text-center">
          <div
            className="bz-tint mx-auto mb-4 grid size-14 place-items-center rounded-[20px]"
            style={{ '--c': '#eba463' } as CSSProperties}
          >
            <ShoppingBag className="size-7" aria-hidden />
          </div>
          <p className="font-display text-xl font-extrabold text-foreground">
            {orders.length === 0 ? 'Aún no hay pedidos registrados' : 'No encontramos pedidos con ese filtro'}
          </p>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted">
            {orders.length === 0
              ? isOperator
                ? 'Cuando te asignen una entrega, aparecerá aquí con su dirección y detalle.'
                : 'Crea tu primer pedido seleccionando un cliente y productos de tu catálogo.'
              : 'Prueba cambiando el estado seleccionado o borrando el texto de búsqueda.'}
          </p>
          {orders.length === 0 && canCreate && (
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="bz-press mt-6 inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-foreground px-6 text-sm font-extrabold text-background"
            >
              <Plus className="size-4" aria-hidden />
              Crear primer pedido
            </button>
          )}
        </section>
      ) : (
        <div className="bz-stagger space-y-4">
          {filteredOrders.map((order) => {
            const nextStep = NEXT_ORDER_STATUS[order.status]
            const isEditing = editingId === order.id
            const isBusy = savingOrderId === order.id

            return (
              <article
                key={order.id}
                className="space-y-4 rounded-[28px] border border-line bg-surface/90 p-[18px] sm:p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-xl font-extrabold text-foreground">
                        {order.contact.name || order.contact.companyName || formatContactHandle(order.contact.phone)}
                      </h3>
                      <span
                        className="bz-tint rounded-full px-3 py-1 text-xs font-bold"
                        style={{ '--c': ORDER_STATUS_COLORS[order.status] } as CSSProperties}
                      >
                        {ORDER_STATUS_LABELS[order.status]}
                      </span>
                    </div>
                    <p className="text-xs text-muted sm:text-sm">
                      {formatContactHandle(order.contact.phone)} · Registrado {formatDateTime(order.createdAt, timezone)}
                    </p>
                  </div>

                  <div className="text-left sm:text-right">
                    <p className="font-display text-[32px] font-extrabold leading-none tracking-[-0.03em] tabular-nums text-foreground">
                      {formatMoney(order.total, currency)}
                    </p>
                    {order.commission !== null && (
                      <p className="mt-1 text-xs font-semibold text-muted">
                        Comisión: {formatMoney(order.commission, currency)}
                      </p>
                    )}
                  </div>
                </div>

                {/* Productos del pedido */}
                <div className="rounded-[20px] border border-line bg-raised p-4">
                  <ul className="divide-y divide-line text-sm">
                    {order.items.map((item) => (
                      <li
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0"
                      >
                        <span className="font-medium text-foreground">
                          {item.quantity} × {item.name}
                        </span>
                        <span className="font-bold tabular-nums text-muted">
                          {formatMoney(item.subtotal, currency)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Detalles de entrega */}
                <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
                  <div className="rounded-[20px] border border-line bg-raised/60 p-3.5">
                    <p className="flex items-center gap-1.5 text-xs font-bold text-muted">
                      <Truck className="size-3.5 text-accent" aria-hidden />
                      Repartidor asignado
                    </p>
                    <p className="mt-1 font-semibold text-foreground">
                      {order.assignedTo ? order.assignedTo.name : 'Sin asignar'}
                    </p>
                  </div>

                  <div className="rounded-[20px] border border-line bg-raised/60 p-3.5">
                    <p className="text-xs font-bold text-muted">Dirección de entrega</p>
                    <p className="mt-1 font-semibold text-foreground">
                      {order.deliveryInfo.address || 'Sin dirección capturada'}
                    </p>
                    {order.deliveryInfo.reference && (
                      <p className="mt-1 text-xs text-muted">{order.deliveryInfo.reference}</p>
                    )}
                  </div>

                  <div className="rounded-[20px] border border-line bg-raised/60 p-3.5">
                    <p className="text-xs font-bold text-muted">Notas</p>
                    <p className="mt-1 text-foreground">{order.notes || 'Sin notas'}</p>
                  </div>
                </div>

                {/* Acciones rápidas */}
                {canEdit && !isEditing && (
                  <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
                    {nextStep && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void patchOrder(
                            order.id,
                            { status: nextStep.status },
                            `Pedido actualizado a ${ORDER_STATUS_LABELS[nextStep.status]}.`
                          )
                        }
                        className="bz-press inline-flex min-h-12 cursor-pointer items-center rounded-full bg-foreground px-5 text-sm font-extrabold text-background disabled:opacity-40"
                      >
                        {isBusy ? 'Actualizando...' : nextStep.actionLabel}
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => openEdit(order)}
                      className="bz-press inline-flex min-h-11 cursor-pointer items-center rounded-full border border-line bg-raised px-4 text-sm font-bold text-foreground disabled:opacity-40"
                    >
                      Editar pedido
                    </button>

                    {order.status !== 'CANCELADO' && order.status !== 'PAGADO' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void patchOrder(order.id, { status: 'CANCELADO' }, 'Pedido marcado como cancelado.')
                        }
                        className="bz-tint bz-press inline-flex min-h-11 cursor-pointer items-center rounded-full px-4 text-sm font-bold disabled:opacity-40"
                        style={{ '--c': '#ff5fa2' } as CSSProperties}
                      >
                        Cancelar pedido
                      </button>
                    )}
                  </div>
                )}

                {/* Edición inline */}
                {canEdit && isEditing && (
                  <div className="space-y-4 border-t border-line pt-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <label className="block space-y-1.5">
                        <span className="block text-sm font-bold text-foreground">Estado del pedido</span>
                        <select
                          value={editStatus}
                          onChange={(e) => setEditStatus(e.target.value as OrderStatus)}
                          className={INPUT_CLASS}
                        >
                          {ORDER_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {ORDER_STATUS_LABELS[st]}
                            </option>
                          ))}
                        </select>
                      </label>

                      {!isOperator && (
                        <label className="block space-y-1.5">
                          <span className="block text-sm font-bold text-foreground">
                            Repartidor o responsable
                          </span>
                          <select
                            value={editAssignedToId}
                            onChange={(e) => setEditAssignedToId(e.target.value)}
                            className={INPUT_CLASS}
                          >
                            <option value="">Sin asignar</option>
                            {members.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}

                      <label className="block space-y-1.5">
                        <span className="block text-sm font-bold text-foreground">Dirección de entrega</span>
                        <input
                          value={editAddress}
                          onChange={(e) => setEditAddress(e.target.value)}
                          placeholder="Calle, número, colonia"
                          className={INPUT_CLASS}
                        />
                      </label>

                      <label className="block space-y-1.5">
                        <span className="block text-sm font-bold text-foreground">Referencia de entrega</span>
                        <input
                          value={editReference}
                          onChange={(e) => setEditReference(e.target.value)}
                          placeholder="Referencias o horario"
                          className={INPUT_CLASS}
                        />
                      </label>

                      {!isOperator && (
                        <label className="block space-y-1.5">
                          <span className="block text-sm font-bold text-foreground">
                            Comisión ({currency})
                          </span>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={editCommission}
                            onChange={(e) => setEditCommission(e.target.value)}
                            placeholder="0.00"
                            className={INPUT_CLASS}
                          />
                        </label>
                      )}

                      <label className="block space-y-1.5">
                        <span className="block text-sm font-bold text-foreground">Notas</span>
                        <textarea
                          value={editNotes}
                          onChange={(e) => setEditNotes(e.target.value)}
                          placeholder="Notas de entrega o cobro"
                          className={`${INPUT_CLASS} min-h-20`}
                        />
                      </label>
                    </div>

                    <div className="flex flex-wrap justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="bz-press inline-flex min-h-11 cursor-pointer items-center rounded-full border border-line bg-raised px-5 text-sm font-bold text-foreground"
                      >
                        Descartar
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleSaveEdit(order.id)}
                        className="bz-press inline-flex min-h-12 cursor-pointer items-center rounded-full bg-foreground px-6 text-sm font-extrabold text-background disabled:opacity-40"
                      >
                        {isBusy ? 'Guardando...' : 'Guardar cambios'}
                      </button>
                    </div>
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
