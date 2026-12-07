'use client'

import React, { useMemo, useState, type CSSProperties } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import type { OfferingType } from '@prisma/client'
import {
  Clock,
  Edit3,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Loader2,
  Package,
  Plus,
  Search,
  Share2,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from 'lucide-react'
import type { SerializedOffering } from '@/lib/catalog/offerings'
import { CatalogImageGalleryInput } from './CatalogImageGalleryInput'
import { ProductAssistantModal } from './ProductAssistantModal'
import { ShareStoreModal } from './ShareStoreModal'

interface CatalogClientProps {
  businessName: string
  businessSlug?: string
  appUrl?: string
  currency: string
  defaultType: OfferingType
  offeringLabel: { singular: string; plural: string }
  canEdit: boolean
  initialOfferings: SerializedOffering[]
  /** Abre el asistente de fotos al entrar (botón + del celular). */
  openAssistant?: boolean
}

interface OfferingFormState {
  id?: string
  type: OfferingType
  name: string
  description: string
  price: string
  compareAtPrice: string
  durationMinutes: string
  imageUrls: string[]
  isActive: boolean
}

const PLACEHOLDER_COLORS = ['#eba463', '#b9a4ff', '#5eead4', '#ff5fa2', '#ffd36b']

const INPUT_CLASS =
  'min-h-12 w-full rounded-[18px] border border-line bg-raised px-4 py-2.5 text-base text-foreground placeholder:text-muted focus:border-accent focus:outline-none sm:text-sm'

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

export function CatalogClient({
  businessName,
  businessSlug,
  appUrl,
  currency,
  defaultType,
  offeringLabel,
  canEdit,
  initialOfferings,
  openAssistant = false,
}: CatalogClientProps) {
  const router = useRouter()
  const [offerings, setOfferings] = useState<SerializedOffering[]>(initialOfferings)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')
  const [modalOpen, setModalOpen] = useState(false)
  const [detailItem, setDetailItem] = useState<SerializedOffering | null>(null)
  const [detailPhotoIdx, setDetailPhotoIdx] = useState(0)
  const [assistantOpen, setAssistantOpen] = useState(openAssistant)
  const [shareOpen, setShareOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)

  const emptyForm = (): OfferingFormState => ({
    type: defaultType,
    name: '',
    description: '',
    price: '',
    compareAtPrice: '',
    durationMinutes: '',
    imageUrls: [],
    isActive: true,
  })

  const [form, setForm] = useState<OfferingFormState>(emptyForm)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return offerings.filter((item) => {
      if (statusFilter === 'active' && !item.isActive) return false
      if (statusFilter === 'inactive' && item.isActive) return false
      if (!q) return true
      return (
        item.name.toLowerCase().includes(q) ||
        (item.description || '').toLowerCase().includes(q)
      )
    })
  }, [offerings, search, statusFilter])

  const openCreate = () => {
    setForm(emptyForm())
    setModalOpen(true)
  }

  const openDetail = (item: SerializedOffering) => {
    setDetailPhotoIdx(0)
    setDetailItem(item)
  }

  const openEdit = (item: SerializedOffering) => {
    setDetailItem(null)
    setForm({
      id: item.id,
      type: item.type,
      name: item.name,
      description: item.description || '',
      price: String(item.price),
      compareAtPrice: item.compareAtPrice !== null ? String(item.compareAtPrice) : '',
      durationMinutes: item.durationMinutes !== null ? String(item.durationMinutes) : '',
      imageUrls: item.imageUrls,
      isActive: item.isActive,
    })
    setModalOpen(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const payload = {
        type: form.type,
        name: form.name.trim(),
        description: form.description.trim() || null,
        price: form.price,
        compareAtPrice: form.compareAtPrice.trim() || null,
        durationMinutes: form.type === 'SERVICE' ? form.durationMinutes.trim() || null : null,
        imageUrls: form.imageUrls,
        isActive: form.isActive,
      }

      const isEdit = Boolean(form.id)
      const res = await fetch(isEdit ? `/api/catalog/${form.id}` : '/api/catalog', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok || !data.ok) {
        toast.error(data.error || 'No se pudo guardar.')
        return
      }

      const saved: SerializedOffering = data.offering
      setOfferings((prev) =>
        isEdit ? prev.map((o) => (o.id === saved.id ? saved : o)) : [saved, ...prev]
      )
      setModalOpen(false)
      toast.success(isEdit ? 'Elemento actualizado.' : 'Agregado al catálogo.')
      router.refresh()
    } catch {
      toast.error('Error de conexión al guardar.')
    } finally {
      setSaving(false)
    }
  }

  const handleToggleActive = async (item: SerializedOffering) => {
    setBusyId(item.id)
    try {
      const res = await fetch(`/api/catalog/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !item.isActive }),
      })
      const data = await res.json()
      if (!res.ok || !data.ok) {
        toast.error(data.error || 'No se pudo cambiar el estado.')
        return
      }
      setOfferings((prev) => prev.map((o) => (o.id === item.id ? data.offering : o)))
      setDetailItem((prev) => (prev && prev.id === item.id ? data.offering : prev))
      toast.success(item.isActive ? 'Pausado en catálogo.' : 'Activado en catálogo.')
    } catch {
      toast.error('Error de red.')
    } finally {
      setBusyId(null)
    }
  }

  const handleDelete = async (item: SerializedOffering) => {
    if (!window.confirm(`¿Eliminar "${item.name}" del catálogo?`)) return
    setBusyId(item.id)
    try {
      const res = await fetch(`/api/catalog/${item.id}`, { method: 'DELETE' })
      const data = await res.json()
      if (!res.ok || !data.ok) {
        toast.error(data.error || 'No se pudo eliminar.')
        return
      }
      setOfferings((prev) => prev.filter((o) => o.id !== item.id))
      setDetailItem((prev) => (prev && prev.id === item.id ? null : prev))
      toast.success('Eliminado del catálogo.')
      router.refresh()
    } catch {
      toast.error('Error de red.')
    } finally {
      setBusyId(null)
    }
  }

  const capitalizedPlural =
    offeringLabel.plural.charAt(0).toUpperCase() + offeringLabel.plural.slice(1)

  const activeCount = offerings.filter((o) => o.isActive).length

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Encabezado */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm text-muted">Catálogo de {businessName}</p>
          <h1 className="font-display text-[32px] font-extrabold leading-tight tracking-[-0.035em] text-foreground sm:text-[38px]">
            {capitalizedPlural}
          </h1>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
            <Sparkles className="size-4 shrink-0 text-accent" aria-hidden />
            La vendedora IA cotiza usando únicamente lo que esté activo aquí.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {businessSlug && (
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className="bz-press inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full border border-line bg-raised px-4 text-sm font-bold text-foreground"
            >
              <Share2 className="size-4 text-accent" aria-hidden />
              Compartir mi tienda
            </button>
          )}
          {canEdit && (
            <>
              <button
                type="button"
                onClick={() => setAssistantOpen(true)}
                className="bz-tint bz-press inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full px-4 text-sm font-bold"
                style={{ '--c': '#b9a4ff' } as CSSProperties}
              >
                <Sparkles className="size-4" aria-hidden />
                Agregar con IA desde fotos
              </button>
              <button
                type="button"
                onClick={openCreate}
                className="bz-press inline-flex min-h-12 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full bg-foreground px-5 text-sm font-extrabold text-background"
              >
                <Plus className="size-4" aria-hidden />
                Agregar {offeringLabel.singular}
              </button>
            </>
          )}
        </div>
      </header>

      {/* Buscador + filtros */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted"
            aria-hidden
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Buscar en ${offeringLabel.plural}...`}
            aria-label={`Buscar en ${offeringLabel.plural}`}
            className="min-h-12 w-full rounded-full border border-line bg-surface pl-11 pr-4 text-sm text-foreground placeholder:text-muted focus:border-accent focus:outline-none"
          />
        </div>
        <div className="flex gap-1.5 rounded-full border border-line bg-surface p-1">
          {(
            [
              { key: 'all', label: `Todos (${offerings.length})` },
              { key: 'active', label: `Activos (${activeCount})` },
              { key: 'inactive', label: 'Pausados' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`bz-press min-h-10 flex-1 cursor-pointer whitespace-nowrap rounded-full px-3.5 text-xs font-bold transition-colors sm:flex-initial ${
                statusFilter === tab.key
                  ? 'bg-foreground text-background'
                  : 'text-muted hover:text-foreground'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Cuadrícula de tarjetas con foto grande */}
      {filtered.length === 0 ? (
        <section className="bz-enter rounded-[28px] border border-dashed border-line bg-surface/90 px-6 py-12 text-center">
          <div
            className="bz-tint mx-auto mb-4 grid size-14 place-items-center rounded-[20px]"
            style={{ '--c': '#5eead4' } as CSSProperties}
          >
            <Package className="size-7" aria-hidden />
          </div>
          <p className="font-display text-xl font-extrabold text-foreground">
            {offerings.length === 0
              ? `Aún no tienes ${offeringLabel.plural} en tu catálogo`
              : 'Sin resultados para tu búsqueda'}
          </p>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted">
            Agrega precios, descripciones y fotos reales para que tu equipo y la vendedora IA respondan con precisión.
          </p>
          {canEdit && offerings.length === 0 && (
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => setAssistantOpen(true)}
                className="bz-press inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-foreground px-6 text-sm font-extrabold text-background"
              >
                <Sparkles className="size-4" aria-hidden />
                Subir con fotos e IA
              </button>
              <button
                type="button"
                onClick={openCreate}
                className="bz-press inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full border border-line bg-raised px-5 text-sm font-bold text-foreground"
              >
                <Plus className="size-4" aria-hidden />
                Crear primer {offeringLabel.singular}
              </button>
            </div>
          )}
        </section>
      ) : (
        <div className="bz-stagger grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item, idx) => {
            const tileColor = PLACEHOLDER_COLORS[idx % PLACEHOLDER_COLORS.length]
            return (
              <article
                key={item.id}
                className={`group flex flex-col justify-between overflow-hidden rounded-[28px] border border-line bg-surface/90 transition-all ${
                  item.isActive ? '' : 'opacity-65'
                }`}
              >
                <button
                  type="button"
                  onClick={() => openDetail(item)}
                  className="bz-press block w-full cursor-pointer text-left"
                >
                  {/* Foto grande */}
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-raised">
                    {item.imageUrls[0] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.imageUrls[0]}
                        alt={item.name}
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-6">
                        <span
                          className="bz-tint grid size-14 place-items-center rounded-[20px]"
                          style={{ '--c': tileColor } as CSSProperties}
                        >
                          {item.type === 'SERVICE' ? (
                            <Wrench className="size-7" aria-hidden />
                          ) : (
                            <Package className="size-7" aria-hidden />
                          )}
                        </span>
                        <span className="text-xs font-semibold text-muted">Sin foto todavía</span>
                      </div>
                    )}

                    <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                      <span
                        className="bz-tint rounded-full px-2.5 py-1 text-[11px] font-bold backdrop-blur-md"
                        style={
                          {
                            '--c': item.type === 'SERVICE' ? '#b9a4ff' : '#eba463',
                          } as CSSProperties
                        }
                      >
                        {item.type === 'SERVICE' ? 'Servicio' : 'Producto'}
                      </span>
                      <span
                        className="bz-tint rounded-full px-2.5 py-1 text-[11px] font-bold backdrop-blur-md"
                        style={
                          {
                            '--c': item.isActive ? '#5eead4' : '#ff5fa2',
                          } as CSSProperties
                        }
                      >
                        {item.isActive ? 'Activo' : 'Pausado'}
                      </span>
                    </div>

                    {item.imageUrls.length > 1 && (
                      <span className="bz-glass absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-full border border-line px-2.5 py-1 text-[11px] font-bold text-foreground">
                        <ImageIcon className="size-3" aria-hidden />
                        {item.imageUrls.length}
                      </span>
                    )}
                  </div>

                  {/* Cuerpo de la tarjeta */}
                  <div className="space-y-2.5 p-[18px]">
                    <h2 className="line-clamp-2 font-display text-lg font-extrabold leading-snug text-foreground">
                      {item.name}
                    </h2>

                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="font-display text-[30px] font-extrabold leading-none tracking-[-0.03em] tabular-nums text-foreground">
                        {formatMoney(item.price, currency)}
                      </span>
                      {item.compareAtPrice !== null && item.compareAtPrice > item.price && (
                        <span className="text-sm font-medium text-muted line-through">
                          {formatMoney(item.compareAtPrice, currency)}
                        </span>
                      )}
                    </div>

                    {item.description && (
                      <p className="line-clamp-2 text-xs leading-relaxed text-muted">
                        {item.description}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs text-muted">
                      {item.durationMinutes && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-raised px-2.5 py-1 font-semibold">
                          <Clock className="size-3.5 text-accent" aria-hidden />
                          {item.durationMinutes} min
                        </span>
                      )}
                      {item.details?.condition && (
                        <span className="rounded-full bg-raised px-2.5 py-1 font-semibold">
                          {item.details.condition}
                        </span>
                      )}
                      {item.details?.stock !== undefined && item.details?.stock !== null && (
                        <span className="rounded-full bg-raised px-2.5 py-1 font-semibold">
                          Stock: {String(item.details.stock)}
                        </span>
                      )}
                    </div>
                  </div>
                </button>

                {canEdit && (
                  <div className="flex items-center justify-between gap-2 border-t border-line px-[18px] py-3">
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => void handleToggleActive(item)}
                      className="bz-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-line bg-raised px-3.5 text-xs font-bold text-foreground disabled:opacity-40"
                    >
                      {item.isActive ? (
                        <>
                          <EyeOff className="size-3.5 text-muted" aria-hidden />
                          Pausar
                        </>
                      ) : (
                        <>
                          <Eye className="size-3.5 text-accent" aria-hidden />
                          Activar
                        </>
                      )}
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEdit(item)}
                        aria-label={`Editar ${item.name}`}
                        className="bz-press inline-flex size-11 cursor-pointer items-center justify-center rounded-full border border-line bg-raised text-foreground"
                      >
                        <Edit3 className="size-4" aria-hidden />
                      </button>
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => void handleDelete(item)}
                        aria-label={`Eliminar ${item.name}`}
                        className="bz-tint bz-press inline-flex size-11 cursor-pointer items-center justify-center rounded-full disabled:opacity-40"
                        style={{ '--c': '#ff5fa2' } as CSSProperties}
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </button>
                    </div>
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}

      {/* Hoja de detalle del producto (sube desde abajo en celular) */}
      {detailItem && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-background/75 backdrop-blur-md sm:items-center sm:p-5"
          onClick={() => setDetailItem(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={detailItem.name}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-t-[32px] border border-line bg-surface shadow-2xl [animation:bz-sheet_.45s_cubic-bezier(.34,1.35,.5,1)_both] sm:rounded-[32px]"
          >
            <div className="mx-auto mt-2.5 h-1.5 w-12 shrink-0 rounded-full bg-line sm:hidden" aria-hidden />

            <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className="bz-tint rounded-full px-3 py-1 text-xs font-bold"
                  style={
                    {
                      '--c': detailItem.type === 'SERVICE' ? '#b9a4ff' : '#eba463',
                    } as CSSProperties
                  }
                >
                  {detailItem.type === 'SERVICE' ? 'Servicio' : 'Producto'}
                </span>
                <span
                  className="bz-tint rounded-full px-3 py-1 text-xs font-bold"
                  style={
                    {
                      '--c': detailItem.isActive ? '#5eead4' : '#ff5fa2',
                    } as CSSProperties
                  }
                >
                  {detailItem.isActive ? 'Activo' : 'Pausado'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDetailItem(null)}
                aria-label="Cerrar detalle"
                className="bz-press inline-flex size-11 cursor-pointer items-center justify-center rounded-full border border-line bg-raised text-foreground"
              >
                <X className="size-5" aria-hidden />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {detailItem.imageUrls.length > 0 && (
                <div className="space-y-2.5">
                  <div className="aspect-[4/3] w-full overflow-hidden rounded-[24px] border border-line bg-raised">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={detailItem.imageUrls[detailPhotoIdx] ?? detailItem.imageUrls[0]}
                      alt={detailItem.name}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  {detailItem.imageUrls.length > 1 && (
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {detailItem.imageUrls.map((url, idx) => (
                        <button
                          key={`${url}-${idx}`}
                          type="button"
                          onClick={() => setDetailPhotoIdx(idx)}
                          className={`bz-press size-14 shrink-0 cursor-pointer overflow-hidden rounded-[14px] border-2 ${
                            detailPhotoIdx === idx ? 'border-accent' : 'border-line opacity-70'
                          }`}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={url} alt="" className="h-full w-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div>
                <h2 className="font-display text-2xl font-extrabold leading-tight text-foreground">
                  {detailItem.name}
                </h2>
                <div className="mt-2 flex flex-wrap items-baseline gap-2.5">
                  <span className="font-display text-[38px] font-extrabold leading-none tracking-[-0.04em] tabular-nums text-foreground">
                    {formatMoney(detailItem.price, currency)}
                  </span>
                  {detailItem.compareAtPrice !== null && detailItem.compareAtPrice > detailItem.price && (
                    <span className="text-base font-medium text-muted line-through">
                      {formatMoney(detailItem.compareAtPrice, currency)}
                    </span>
                  )}
                </div>
              </div>

              {detailItem.description && (
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted">
                  {detailItem.description}
                </p>
              )}

              {(detailItem.durationMinutes ||
                detailItem.details?.condition ||
                detailItem.details?.stock !== undefined ||
                detailItem.details?.audience ||
                (detailItem.details?.facts && detailItem.details.facts.length > 0) ||
                (detailItem.details?.sellingPoints && detailItem.details.sellingPoints.length > 0)) && (
                <div className="space-y-2.5 rounded-[22px] border border-line bg-raised p-4 text-sm">
                  <p className="font-display text-sm font-bold text-foreground">
                    Lo que sabe tu vendedora IA
                  </p>
                  <div className="flex flex-wrap gap-2 text-xs">
                    {detailItem.durationMinutes && (
                      <span className="rounded-full border border-line bg-surface px-3 py-1 font-semibold text-foreground">
                        Duración: {detailItem.durationMinutes} min
                      </span>
                    )}
                    {detailItem.details?.condition && (
                      <span className="rounded-full border border-line bg-surface px-3 py-1 font-semibold text-foreground">
                        Estado: {detailItem.details.condition}
                      </span>
                    )}
                    {detailItem.details?.stock !== undefined && detailItem.details?.stock !== null && (
                      <span className="rounded-full border border-line bg-surface px-3 py-1 font-semibold text-foreground">
                        Existencias: {String(detailItem.details.stock)}
                      </span>
                    )}
                  </div>
                  {detailItem.details?.audience && (
                    <p className="text-xs text-muted">
                      <span className="font-bold text-foreground">Ideal para: </span>
                      {detailItem.details.audience}
                    </p>
                  )}
                  {detailItem.details?.facts && detailItem.details.facts.length > 0 && (
                    <p className="text-xs text-muted">
                      <span className="font-bold text-foreground">Datos: </span>
                      {detailItem.details.facts.join(' · ')}
                    </p>
                  )}
                  {detailItem.details?.sellingPoints && detailItem.details.sellingPoints.length > 0 && (
                    <p className="text-xs text-muted">
                      <span className="font-bold text-foreground">Puntos fuertes: </span>
                      {detailItem.details.sellingPoints.join(' · ')}
                    </p>
                  )}
                </div>
              )}
            </div>

            {canEdit && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-surface px-5 py-4 pb-[max(16px,env(safe-area-inset-bottom))]">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busyId === detailItem.id}
                    onClick={() => void handleToggleActive(detailItem)}
                    className="bz-press inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-line bg-raised px-4 text-xs font-bold text-foreground disabled:opacity-40"
                  >
                    {detailItem.isActive ? (
                      <>
                        <EyeOff className="size-4 text-muted" aria-hidden />
                        Pausar
                      </>
                    ) : (
                      <>
                        <Eye className="size-4 text-accent" aria-hidden />
                        Activar
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={busyId === detailItem.id}
                    onClick={() => void handleDelete(detailItem)}
                    className="bz-tint bz-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full px-4 text-xs font-bold disabled:opacity-40"
                    style={{ '--c': '#ff5fa2' } as CSSProperties}
                  >
                    <Trash2 className="size-4" aria-hidden />
                    Eliminar
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => openEdit(detailItem)}
                  className="bz-press inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-foreground px-6 text-sm font-extrabold text-background"
                >
                  <Edit3 className="size-4" aria-hidden />
                  Editar
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Compartir mi tienda */}
      {shareOpen && businessSlug && (
        <ShareStoreModal
          businessName={businessName}
          businessSlug={businessSlug}
          baseUrl={appUrl}
          sampleProducts={offerings.filter((o) => o.isActive).map((o) => o.name)}
          onClose={() => setShareOpen(false)}
        />
      )}

      {/* Modal Asistente con IA desde fotos */}
      {assistantOpen && (
        <ProductAssistantModal
          currency={currency}
          onClose={() => setAssistantOpen(false)}
          onSaved={(createdOfferings) => {
            setOfferings((prev) => [...createdOfferings, ...prev])
            setAssistantOpen(false)
            toast.success(
              `Se guardaron ${createdOfferings.length} elemento${createdOfferings.length === 1 ? '' : 's'} en tu catálogo.`
            )
            router.refresh()
          }}
        />
      )}

      {/* Hoja / Modal Crear o Editar */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-background/75 backdrop-blur-md sm:items-center sm:p-5">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={form.id ? `Editar ${offeringLabel.singular}` : `Nuevo ${offeringLabel.singular}`}
            className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-[32px] border border-line bg-surface shadow-2xl [animation:bz-sheet_.45s_cubic-bezier(.34,1.35,.5,1)_both] sm:rounded-[32px]"
          >
            <div className="mx-auto mt-2.5 h-1.5 w-12 shrink-0 rounded-full bg-line sm:hidden" aria-hidden />

            <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
              <h2 className="font-display text-xl font-extrabold text-foreground">
                {form.id ? `Editar ${offeringLabel.singular}` : `Nuevo ${offeringLabel.singular}`}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Cerrar formulario"
                className="bz-press inline-flex size-11 cursor-pointer items-center justify-center rounded-full border border-line bg-raised text-foreground"
              >
                <X className="size-5" aria-hidden />
              </button>
            </div>

            <form onSubmit={handleSave} className="flex-1 space-y-4 overflow-y-auto p-5 pb-[max(24px,env(safe-area-inset-bottom))]">
              <div className="grid grid-cols-2 gap-2 rounded-full border border-line bg-raised p-1">
                {(
                  [
                    { value: 'PRODUCT', label: 'Producto' },
                    { value: 'SERVICE', label: 'Servicio' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, type: opt.value }))}
                    className={`bz-press min-h-11 cursor-pointer rounded-full text-sm font-bold transition-colors ${
                      form.type === opt.value
                        ? 'bg-foreground text-background'
                        : 'text-muted hover:text-foreground'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <label className="block space-y-1.5">
                <span className="block text-sm font-bold text-foreground">Nombre *</span>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="Ej. Paquete Premium, Limpieza Dental..."
                  className={INPUT_CLASS}
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className="block text-sm font-bold text-foreground">Precio ({currency}) *</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={form.price}
                    onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
                    placeholder="0.00"
                    className={INPUT_CLASS}
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="block text-sm font-bold text-foreground">Precio anterior</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.compareAtPrice}
                    onChange={(e) => setForm((f) => ({ ...f, compareAtPrice: e.target.value }))}
                    placeholder="Opcional"
                    className={INPUT_CLASS}
                  />
                </label>
              </div>

              {form.type === 'SERVICE' && (
                <label className="block space-y-1.5">
                  <span className="block text-sm font-bold text-foreground">
                    Duración estimada (minutos)
                  </span>
                  <input
                    type="number"
                    min="5"
                    max="1440"
                    value={form.durationMinutes}
                    onChange={(e) => setForm((f) => ({ ...f, durationMinutes: e.target.value }))}
                    placeholder="Ej. 45"
                    className={INPUT_CLASS}
                  />
                </label>
              )}

              <label className="block space-y-1.5">
                <span className="block text-sm font-bold text-foreground">
                  Descripción / qué incluye
                </span>
                <textarea
                  rows={3}
                  maxLength={2000}
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="Incluye especificaciones, garantía o beneficios clave para la vendedora IA."
                  className={`${INPUT_CLASS} min-h-24 resize-none`}
                />
              </label>

              <CatalogImageGalleryInput
                value={form.imageUrls}
                onChange={(nextUrls) => setForm((f) => ({ ...f, imageUrls: nextUrls }))}
                disabled={saving}
              />

              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
                  className="size-5 rounded border-line accent-accent"
                />
                Visible y disponible para ventas / IA
              </label>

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
                  className="bz-press inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-full bg-foreground px-6 text-sm font-extrabold text-background disabled:opacity-50"
                >
                  {saving && <Loader2 className="size-4 animate-spin" aria-hidden />}
                  {form.id ? 'Guardar cambios' : 'Agregar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
