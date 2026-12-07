'use client'

import React, { useMemo, useState, type CSSProperties } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import type { ContactSource, ContactStage, MessageAuthor, MessageDirection } from '@prisma/client'
import {
  Ban,
  Bot,
  Building2,
  Edit3,
  Hand,
  Kanban,
  List,
  Loader2,
  MapPin,
  MessageSquare,
  Phone,
  Plus,
  Search,
  Tag,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react'
import {
  CONTACT_SOURCE_LABELS,
  CONTACT_STAGE_LABELS,
  CONTACT_STAGES,
  extractAiAlert,
  MESSAGE_AUTHOR_LABELS,
  needsHumanAttention,
} from '@/lib/crm/contacts'
import { SalesPipeline } from '@/components/dashboard/pipeline/SalesPipeline'
import { formatContactHandle } from '@/lib/meta/parse'

export interface SerializedContact {
  id: string
  phone: string
  name: string | null
  companyName: string | null
  address: string | null
  area: string | null
  source: ContactSource
  stage: ContactStage
  tags: string[]
  notes: string | null
  optedOut: boolean
  optedOutAt: string | null
  lastInboundAt: string | null
  lastOutboundAt: string | null
  assignedToId: string | null
  assignedTo: {
    id: string
    user: { name: string | null; email: string }
  } | null
  aiEnabled: boolean | null
  lastMessage: {
    direction: MessageDirection
    author: MessageAuthor
    body: string | null
    createdAt: string
  } | null
  _count: {
    conversations: number
    orders: number
    appointments: number
  }
  updatedAt: string
}

export interface AssigneeOption {
  id: string
  label: string
}

interface ContactsClientProps {
  businessName: string
  canEdit: boolean
  members: AssigneeOption[]
  initialContacts: SerializedContact[]
}

const STAGE_COLORS: Record<ContactStage, string> = {
  NUEVO: '#eba463',
  CONTACTADO: '#b9a4ff',
  INTERESADO: '#ffd36b',
  NEGOCIANDO: '#7c5cff',
  CLIENTE: '#5eead4',
  PERDIDO: '#ff5fa2',
}

const INPUT_CLASS =
  'min-h-11 w-full rounded-[16px] border border-line bg-raised px-3.5 py-2 text-base text-foreground placeholder:text-muted focus:border-accent focus:outline-none disabled:opacity-50 sm:text-sm'

interface ContactFormState {
  id?: string
  phone: string
  name: string
  companyName: string
  area: string
  address: string
  stage: ContactStage
  tagsText: string
  notes: string
  assignedToId: string
  optedOut: boolean
}

export function ContactsClient({
  businessName,
  canEdit,
  members,
  initialContacts,
}: ContactsClientProps) {
  const router = useRouter()
  const [contacts, setContacts] = useState<SerializedContact[]>(initialContacts)
  const [viewMode, setViewMode] = useState<'list' | 'pipeline'>('list')
  const [search, setSearch] = useState('')
  const [stageFilter, setStageFilter] = useState<ContactStage | 'ALL'>('ALL')
  const [sourceFilter, setSourceFilter] = useState<ContactSource | 'ALL'>('ALL')
  const [onlyOptedOut, setOnlyOptedOut] = useState(false)
  const [onlyNeedsHuman, setOnlyNeedsHuman] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [saving, setSaving] = useState(false)

  const emptyForm = (): ContactFormState => ({
    phone: '',
    name: '',
    companyName: '',
    area: '',
    address: '',
    stage: 'NUEVO',
    tagsText: '',
    notes: '',
    assignedToId: '',
    optedOut: false,
  })
  const [form, setForm] = useState<ContactFormState>(emptyForm)

  const countsByStage = useMemo(() => {
    const map: Record<ContactStage, number> = {
      NUEVO: 0,
      CONTACTADO: 0,
      INTERESADO: 0,
      NEGOCIANDO: 0,
      CLIENTE: 0,
      PERDIDO: 0,
    }
    for (const c of contacts) map[c.stage]++
    return map
  }, [contacts])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const qDigits = q.replace(/\D/g, '')
    return contacts.filter((c) => {
      if (viewMode === 'list' && stageFilter !== 'ALL' && c.stage !== stageFilter) return false
      if (sourceFilter !== 'ALL' && c.source !== sourceFilter) return false
      if (onlyOptedOut && !c.optedOut) return false
      if (
        onlyNeedsHuman &&
        !needsHumanAttention({
          aiEnabled: c.aiEnabled,
          lastMessageDirection: c.lastMessage?.direction ?? null,
        })
      ) {
        return false
      }
      if (!q) return true
      return (
        (c.name || '').toLowerCase().includes(q) ||
        (c.companyName || '').toLowerCase().includes(q) ||
        (c.area || '').toLowerCase().includes(q) ||
        (c.notes || '').toLowerCase().includes(q) ||
        c.tags.some((t) => t.toLowerCase().includes(q)) ||
        (qDigits.length >= 3 && c.phone.includes(qDigits)) ||
        c.phone.includes(q)
      )
    })
  }, [contacts, viewMode, search, stageFilter, sourceFilter, onlyOptedOut, onlyNeedsHuman])

  const openCreate = () => {
    setForm(emptyForm())
    setModalOpen(true)
  }

  const openEdit = (c: SerializedContact) => {
    setForm({
      id: c.id,
      phone: c.phone,
      name: c.name || '',
      companyName: c.companyName || '',
      area: c.area || '',
      address: c.address || '',
      stage: c.stage,
      tagsText: c.tags.join(', '),
      notes: c.notes || '',
      assignedToId: c.assignedToId || '',
      optedOut: c.optedOut,
    })
    setModalOpen(true)
  }

  const handleStageQuickChange = async (contact: SerializedContact, nextStage: ContactStage) => {
    if (contact.stage === nextStage) return
    setBusyId(contact.id)
    try {
      const res = await fetch(`/api/contacts/${contact.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stage: nextStage }),
      })
      const data = await res.json()
      if (!res.ok || !data.ok) {
        toast.error(data.error || 'No se pudo cambiar la etapa.')
        return
      }
      setContacts((prev) =>
        prev.map((c) => (c.id === contact.id ? { ...c, stage: nextStage } : c))
      )
      toast.success(`Etapa actualizada a ${CONTACT_STAGE_LABELS[nextStage]}.`)
    } catch {
      toast.error('Error de conexión.')
    } finally {
      setBusyId(null)
    }
  }

  const handleToggleAi = async (contact: SerializedContact) => {
    if (contact.aiEnabled === null) return
    const nextAi = !contact.aiEnabled
    setBusyId(contact.id)
    try {
      const res = await fetch(`/api/contacts/${contact.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ aiEnabled: nextAi }),
      })
      const data = await res.json()
      if (!res.ok || !data.ok) {
        toast.error(data.error || 'No se pudo cambiar el modo de atención.')
        return
      }
      setContacts((prev) =>
        prev.map((c) => (c.id === contact.id ? { ...c, aiEnabled: nextAi } : c))
      )
      toast.success(
        nextAi ? 'Vendedora IA reactivada para este contacto.' : 'Chat pausado para atención humana.'
      )
    } catch {
      toast.error('Error de conexión.')
    } finally {
      setBusyId(null)
    }
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const tags = form.tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)

      const isEdit = Boolean(form.id)
      const payload = isEdit
        ? {
            name: form.name.trim() || null,
            companyName: form.companyName.trim() || null,
            area: form.area.trim() || null,
            address: form.address.trim() || null,
            stage: form.stage,
            tags,
            notes: form.notes.trim() || null,
            assignedToId: form.assignedToId || null,
            optedOut: form.optedOut,
          }
        : {
            phone: form.phone,
            name: form.name.trim() || null,
            companyName: form.companyName.trim() || null,
            area: form.area.trim() || null,
            address: form.address.trim() || null,
            stage: form.stage,
            tags,
            notes: form.notes.trim() || null,
            assignedToId: form.assignedToId || null,
          }

      const res = await fetch(isEdit ? `/api/contacts/${form.id}` : '/api/contacts', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok || !data.ok) {
        toast.error(data.error || 'No se pudo guardar el contacto.')
        return
      }

      const latestConv = Array.isArray(data.contact.conversations)
        ? data.contact.conversations[0]
        : null
      const latestMsg = Array.isArray(latestConv?.messages) ? latestConv.messages[0] : null
      const saved: SerializedContact = {
        ...data.contact,
        aiEnabled: latestConv ? latestConv.aiEnabled : null,
        lastMessage: latestMsg
          ? {
              direction: latestMsg.direction,
              author: latestMsg.author,
              body: latestMsg.body ?? null,
              createdAt: latestMsg.createdAt,
            }
          : null,
      }
      setContacts((prev) =>
        isEdit ? prev.map((c) => (c.id === saved.id ? saved : c)) : [saved, ...prev]
      )
      setModalOpen(false)
      toast.success(isEdit ? 'Contacto actualizado.' : 'Contacto registrado.')
      router.refresh()
    } catch {
      toast.error('Error de conexión al guardar.')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (contact: SerializedContact) => {
    const label = contact.name || contact.companyName || formatContactHandle(contact.phone)
    if (!window.confirm(`¿Eliminar a ${label} del CRM?`)) return
    setBusyId(contact.id)
    try {
      const res = await fetch(`/api/contacts/${contact.id}`, { method: 'DELETE' })
      const data = await res.json()
      if (!res.ok || !data.ok) {
        toast.error(data.error || 'No se pudo eliminar.')
        return
      }
      setContacts((prev) => prev.filter((c) => c.id !== contact.id))
      toast.success('Contacto eliminado.')
      router.refresh()
    } catch {
      toast.error('Error de conexión.')
    } finally {
      setBusyId(null)
    }
  }

  const needsHumanCount = contacts.filter((c) =>
    needsHumanAttention({
      aiEnabled: c.aiEnabled,
      lastMessageDirection: c.lastMessage?.direction ?? null,
    })
  ).length

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Encabezado */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm text-muted">Clientes de {businessName}</p>
          <h1 className="font-display text-[32px] font-extrabold leading-tight tracking-[-0.035em] text-foreground sm:text-[38px]">
            Contactos y embudo
          </h1>
          <p className="mt-1 text-sm text-muted">
            Leads entrantes por WhatsApp, Messenger e Instagram, prospectos del Cazador y clientes registrados.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            role="tablist"
            aria-label="Vista de contactos"
            className="grid w-full grid-cols-2 rounded-full border border-line bg-surface p-1 sm:inline-flex sm:w-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'list'}
              onClick={() => setViewMode('list')}
              className={`bz-press inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full px-4 text-xs font-bold transition-colors ${
                viewMode === 'list'
                  ? 'bg-foreground text-background'
                  : 'text-muted hover:text-foreground'
              }`}
            >
              <List className="size-4" aria-hidden />
              Lista
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'pipeline'}
              onClick={() => setViewMode('pipeline')}
              className={`bz-press inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full px-4 text-xs font-bold transition-colors ${
                viewMode === 'pipeline'
                  ? 'bg-foreground text-background'
                  : 'text-muted hover:text-foreground'
              }`}
            >
              <Kanban className="size-4" aria-hidden />
              Embudo
            </button>
          </div>

          {canEdit && (
            <button
              type="button"
              onClick={openCreate}
              className="bz-press inline-flex min-h-12 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full bg-foreground px-5 text-sm font-extrabold text-background"
            >
              <Plus className="size-4" aria-hidden />
              Nuevo contacto
            </button>
          )}
        </div>
      </header>

      {/* KPIs por etapa (vista Lista) */}
      {viewMode === 'list' && (
        <div className="bz-stagger grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-7">
          <button
            type="button"
            onClick={() => setStageFilter('ALL')}
            className={`bz-press cursor-pointer rounded-[22px] border p-3.5 text-left transition-colors ${
              stageFilter === 'ALL'
                ? 'border-transparent bg-foreground text-background'
                : 'border-line bg-surface/90 text-foreground hover:border-accent/50'
            }`}
          >
            <p className={`text-xs font-semibold ${stageFilter === 'ALL' ? 'opacity-75' : 'text-muted'}`}>
              Todos
            </p>
            <p className="mt-1 font-display text-2xl font-extrabold tabular-nums">{contacts.length}</p>
          </button>

          {CONTACT_STAGES.map((stage) => {
            const active = stageFilter === stage
            return (
              <button
                key={stage}
                type="button"
                onClick={() => setStageFilter(active ? 'ALL' : stage)}
                className={`bz-press cursor-pointer rounded-[22px] border p-3.5 text-left transition-colors ${
                  active
                    ? 'border-transparent bg-foreground text-background'
                    : 'border-line bg-surface/90 text-foreground hover:border-accent/50'
                }`}
              >
                <p
                  className={`truncate text-xs font-semibold ${active ? 'opacity-75' : 'text-muted'}`}
                >
                  {CONTACT_STAGE_LABELS[stage]}
                </p>
                <p className="mt-1 font-display text-2xl font-extrabold tabular-nums">
                  {countsByStage[stage]}
                </p>
              </button>
            )
          })}
        </div>
      )}

      {/* Búsqueda y filtros */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted"
            aria-hidden
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nombre, negocio, teléfono, zona o etiqueta..."
            aria-label="Buscar contactos"
            className="min-h-12 w-full rounded-full border border-line bg-surface pl-11 pr-4 text-sm text-foreground placeholder:text-muted focus:border-accent focus:outline-none"
          />
        </div>

        <select
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value as ContactSource | 'ALL')}
          aria-label="Filtrar por origen"
          className="min-h-12 rounded-full border border-line bg-surface px-4 text-xs font-bold text-foreground focus:border-accent focus:outline-none"
        >
          <option value="ALL">Todos los orígenes</option>
          <option value="ENTRANTE">WhatsApp entrante</option>
          <option value="CAZADOR">Cazador</option>
          <option value="MANUAL">Manual</option>
        </select>

        <button
          type="button"
          onClick={() => setOnlyNeedsHuman((v) => !v)}
          className={`bz-press inline-flex min-h-12 cursor-pointer items-center justify-center gap-1.5 rounded-full border px-4 text-xs font-bold transition-colors ${
            onlyNeedsHuman
              ? 'bz-tint border-transparent'
              : 'border-line bg-surface text-muted hover:text-foreground'
          }`}
          style={onlyNeedsHuman ? ({ '--c': '#ffd36b' } as CSSProperties) : undefined}
        >
          <Hand className="size-3.5" aria-hidden />
          Requieren persona ({needsHumanCount})
        </button>

        <button
          type="button"
          onClick={() => setOnlyOptedOut((v) => !v)}
          className={`bz-press inline-flex min-h-12 cursor-pointer items-center justify-center gap-1.5 rounded-full border px-4 text-xs font-bold transition-colors ${
            onlyOptedOut
              ? 'bz-tint border-transparent'
              : 'border-line bg-surface text-muted hover:text-foreground'
          }`}
          style={onlyOptedOut ? ({ '--c': '#ff5fa2' } as CSSProperties) : undefined}
        >
          <Ban className="size-3.5" aria-hidden />
          BAJA ({contacts.filter((c) => c.optedOut).length})
        </button>
      </div>

      {/* Lista o Embudo */}
      {viewMode === 'pipeline' ? (
        <SalesPipeline
          contacts={filtered}
          canEdit={canEdit}
          busyId={busyId}
          onChangeStage={handleStageQuickChange}
          onEditContact={openEdit}
        />
      ) : filtered.length === 0 ? (
        <section className="bz-enter rounded-[28px] border border-dashed border-line bg-surface/90 px-6 py-12 text-center">
          <div
            className="bz-tint mx-auto mb-4 grid size-14 place-items-center rounded-[20px]"
            style={{ '--c': '#b9a4ff' } as CSSProperties}
          >
            <Users className="size-7" aria-hidden />
          </div>
          <p className="font-display text-xl font-extrabold text-foreground">
            {contacts.length === 0 ? 'Todavía no hay contactos en este negocio' : 'Sin coincidencias'}
          </p>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted">
            En cuanto alguien escriba a tu WhatsApp conectado o agregues un cliente manualmente, aparecerá aquí con su historial y etapa.
          </p>
        </section>
      ) : (
        <div className="bz-stagger space-y-3">
          {filtered.map((contact) => {
            const waitingHuman = needsHumanAttention({
              aiEnabled: contact.aiEnabled,
              lastMessageDirection: contact.lastMessage?.direction ?? null,
            })
            const aiAlert = extractAiAlert(contact.notes)

            return (
              <article
                key={contact.id}
                className="flex flex-col justify-between gap-4 rounded-[28px] border border-line bg-surface/90 p-[18px] lg:flex-row lg:items-center"
              >
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate font-display text-base font-extrabold text-foreground">
                      {contact.name || contact.companyName || formatContactHandle(contact.phone)}
                    </h2>
                    {contact.companyName && contact.name && (
                      <span className="inline-flex items-center gap-1 text-xs text-muted">
                        <Building2 className="size-3" aria-hidden />
                        {contact.companyName}
                      </span>
                    )}
                    <span className="rounded-full border border-line bg-raised px-2.5 py-0.5 text-[11px] font-bold text-muted">
                      {CONTACT_SOURCE_LABELS[contact.source]}
                    </span>
                    {contact.optedOut && (
                      <span
                        className="bz-tint inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                        style={{ '--c': '#ff5fa2' } as CSSProperties}
                      >
                        <Ban className="size-3" aria-hidden />
                        BAJA — No escribir
                      </span>
                    )}
                    {waitingHuman ? (
                      <span
                        className="bz-tint inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                        style={{ '--c': '#ffd36b' } as CSSProperties}
                      >
                        <Hand className="size-3" aria-hidden />
                        Esperando persona
                      </span>
                    ) : contact.aiEnabled === false ? (
                      <span
                        className="bz-tint inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                        style={{ '--c': '#eba463' } as CSSProperties}
                      >
                        <Hand className="size-3" aria-hidden />
                        Atiende persona
                      </span>
                    ) : null}
                    {aiAlert === 'READY_TO_CLOSE' && (
                      <span
                        className="bz-tint rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                        style={{ '--c': '#d4ff3a' } as CSSProperties}
                      >
                        Listo para cerrar
                      </span>
                    )}
                    {aiAlert === 'HANDOFF' && (
                      <span
                        className="bz-tint rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                        style={{ '--c': '#b9a4ff' } as CSSProperties}
                      >
                        Pasado a humano
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                    <span className="inline-flex items-center gap-1 font-mono text-foreground/85">
                      <Phone className="size-3 text-accent" aria-hidden />
                      {formatContactHandle(contact.phone)}
                    </span>
                    {contact.area && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="size-3" aria-hidden />
                        {contact.area}
                      </span>
                    )}
                    {contact.assignedTo && (
                      <span className="inline-flex items-center gap-1 font-semibold text-accent">
                        <UserCheck className="size-3" aria-hidden />
                        {contact.assignedTo.user.name || contact.assignedTo.user.email}
                      </span>
                    )}
                    {contact._count.conversations > 0 && (
                      <span className="inline-flex items-center gap-1 font-semibold text-foreground">
                        <MessageSquare className="size-3 text-accent" aria-hidden />
                        {contact._count.conversations} chat
                      </span>
                    )}
                  </div>

                  {contact.lastMessage?.body && (
                    <p className="line-clamp-1 text-xs text-foreground/85">
                      <span className="mr-1.5 font-bold text-muted">
                        {MESSAGE_AUTHOR_LABELS[contact.lastMessage.author]}:
                      </span>
                      {contact.lastMessage.body}
                    </p>
                  )}

                  {contact.notes && (
                    <p className="line-clamp-1 text-xs text-muted">{contact.notes}</p>
                  )}

                  {contact.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {contact.tags.map((tag) => (
                        <span
                          key={tag}
                          className="bz-tint inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                          style={{ '--c': '#5eead4' } as CSSProperties}
                        >
                          <Tag className="size-2.5" aria-hidden />
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {canEdit && contact.aiEnabled !== null && (
                    <button
                      type="button"
                      disabled={busyId === contact.id}
                      onClick={() => void handleToggleAi(contact)}
                      className="bz-tint bz-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-xs font-bold disabled:opacity-40"
                      style={
                        {
                          '--c': contact.aiEnabled ? '#5eead4' : '#ffd36b',
                        } as CSSProperties
                      }
                      title={
                        contact.aiEnabled
                          ? 'Pausar IA y atender como humano'
                          : 'Reactivar Vendedora IA en este chat'
                      }
                    >
                      {contact.aiEnabled ? (
                        <>
                          <Bot className="size-3.5" aria-hidden />
                          IA activa
                        </>
                      ) : (
                        <>
                          <Hand className="size-3.5" aria-hidden />
                          Reactivar IA
                        </>
                      )}
                    </button>
                  )}

                  {canEdit ? (
                    <select
                      value={contact.stage}
                      disabled={busyId === contact.id}
                      onChange={(e) =>
                        void handleStageQuickChange(contact, e.target.value as ContactStage)
                      }
                      aria-label={`Etapa de ${contact.name || contact.phone}`}
                      className="bz-tint min-h-11 cursor-pointer rounded-full px-3.5 text-xs font-bold focus:outline-none"
                      style={{ '--c': STAGE_COLORS[contact.stage] } as CSSProperties}
                    >
                      {CONTACT_STAGES.map((st) => (
                        <option key={st} value={st} className="bg-surface text-foreground">
                          {CONTACT_STAGE_LABELS[st]}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span
                      className="bz-tint inline-flex min-h-9 items-center rounded-full px-3 text-xs font-bold"
                      style={{ '--c': STAGE_COLORS[contact.stage] } as CSSProperties}
                    >
                      {CONTACT_STAGE_LABELS[contact.stage]}
                    </span>
                  )}

                  {canEdit && (
                    <>
                      <button
                        type="button"
                        onClick={() => openEdit(contact)}
                        aria-label="Editar contacto"
                        className="bz-press inline-flex size-11 cursor-pointer items-center justify-center rounded-full border border-line bg-raised text-foreground"
                      >
                        <Edit3 className="size-4" aria-hidden />
                      </button>
                      <button
                        type="button"
                        disabled={busyId === contact.id}
                        onClick={() => void handleDelete(contact)}
                        aria-label="Eliminar contacto"
                        className="bz-tint bz-press inline-flex size-11 cursor-pointer items-center justify-center rounded-full disabled:opacity-40"
                        style={{ '--c': '#ff5fa2' } as CSSProperties}
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </button>
                    </>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}

      {/* Hoja / Modal Crear o Editar Contacto */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-background/75 backdrop-blur-md sm:items-center sm:p-5">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={form.id ? 'Editar contacto' : 'Nuevo contacto'}
            className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-[32px] border border-line bg-surface shadow-2xl [animation:bz-sheet_.45s_cubic-bezier(.34,1.35,.5,1)_both] sm:rounded-[32px]"
          >
            <div className="mx-auto mt-2.5 h-1.5 w-12 shrink-0 rounded-full bg-line sm:hidden" aria-hidden />

            <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
              <h2 className="font-display text-xl font-extrabold text-foreground">
                {form.id ? 'Editar contacto' : 'Nuevo contacto'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Cerrar"
                className="bz-press inline-flex size-11 cursor-pointer items-center justify-center rounded-full border border-line bg-raised text-foreground"
              >
                <X className="size-5" aria-hidden />
              </button>
            </div>

            <form
              onSubmit={handleSave}
              className="flex-1 space-y-4 overflow-y-auto p-5 pb-[max(24px,env(safe-area-inset-bottom))]"
            >
              <label className="block space-y-1.5">
                <span className="block text-sm font-bold text-foreground">
                  Teléfono WhatsApp (con código de país) *
                </span>
                <input
                  type="tel"
                  required
                  disabled={Boolean(form.id)}
                  value={form.phone}
                  onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                  placeholder="52 1 55 1234 5678"
                  className={INPUT_CLASS}
                />
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block space-y-1.5">
                  <span className="block text-sm font-bold text-foreground">Nombre</span>
                  <input
                    type="text"
                    maxLength={120}
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="Nombre del contacto"
                    className={INPUT_CLASS}
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="block text-sm font-bold text-foreground">Negocio / Empresa</span>
                  <input
                    type="text"
                    maxLength={120}
                    value={form.companyName}
                    onChange={(e) => setForm((f) => ({ ...f, companyName: e.target.value }))}
                    placeholder="Opcional"
                    className={INPUT_CLASS}
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block space-y-1.5">
                  <span className="block text-sm font-bold text-foreground">Etapa</span>
                  <select
                    value={form.stage}
                    onChange={(e) => setForm((f) => ({ ...f, stage: e.target.value as ContactStage }))}
                    className={INPUT_CLASS}
                  >
                    {CONTACT_STAGES.map((st) => (
                      <option key={st} value={st}>
                        {CONTACT_STAGE_LABELS[st]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="block text-sm font-bold text-foreground">Responsable</span>
                  <select
                    value={form.assignedToId}
                    onChange={(e) => setForm((f) => ({ ...f, assignedToId: e.target.value }))}
                    className={INPUT_CLASS}
                  >
                    <option value="">Sin asignar</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block space-y-1.5">
                  <span className="block text-sm font-bold text-foreground">Zona / Ciudad</span>
                  <input
                    type="text"
                    maxLength={80}
                    value={form.area}
                    onChange={(e) => setForm((f) => ({ ...f, area: e.target.value }))}
                    placeholder="Ej. CDMX Sur"
                    className={INPUT_CLASS}
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="block text-sm font-bold text-foreground">
                    Etiquetas (coma-separadas)
                  </span>
                  <input
                    type="text"
                    value={form.tagsText}
                    onChange={(e) => setForm((f) => ({ ...f, tagsText: e.target.value }))}
                    placeholder="vip, mayoreo, urgente"
                    className={INPUT_CLASS}
                  />
                </label>
              </div>

              <label className="block space-y-1.5">
                <span className="block text-sm font-bold text-foreground">Dirección</span>
                <input
                  type="text"
                  maxLength={240}
                  value={form.address}
                  onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                  placeholder="Opcional"
                  className={INPUT_CLASS}
                />
              </label>

              <label className="block space-y-1.5">
                <span className="block text-sm font-bold text-foreground">Notas</span>
                <textarea
                  rows={3}
                  maxLength={3000}
                  value={form.notes}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                  placeholder="Contexto de la negociación, pedido o seguimiento..."
                  className={`${INPUT_CLASS} min-h-24 resize-none`}
                />
              </label>

              {form.id && (
                <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-xs font-bold text-pink">
                  <input
                    type="checkbox"
                    checked={form.optedOut}
                    onChange={(e) => setForm((f) => ({ ...f, optedOut: e.target.checked }))}
                    className="size-5 rounded border-line accent-pink"
                  />
                  Marcado como BAJA (no volver a enviar mensajes automáticos)
                </label>
              )}

              <div className="flex flex-col-reverse gap-2.5 border-t border-line pt-4 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="bz-press inline-flex min-h-12 cursor-pointer items-center justify-center rounded-full border border-line bg-raised px-5 text-sm font-bold text-foreground"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="bz-press inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-full bg-foreground px-6 text-sm font-extrabold text-background disabled:opacity-40"
                >
                  {saving && <Loader2 className="size-4 animate-spin" aria-hidden />}
                  {form.id ? 'Guardar cambios' : 'Crear contacto'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
