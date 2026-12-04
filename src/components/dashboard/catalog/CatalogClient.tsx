'use client'

import React, { useMemo, useState } from 'react'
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
  Sparkles,
  Trash2,
  Wrench,
  X,
} from 'lucide-react'
import type { SerializedOffering } from '@/lib/catalog/offerings'

interface CatalogClientProps {
  businessName: string
  currency: string
  defaultType: OfferingType
  offeringLabel: { singular: string; plural: string }
  canEdit: boolean
  initialOfferings: SerializedOffering[]
}

interface OfferingFormState {
  id?: string
  type: OfferingType
  name: string
  description: string
  price: string
  compareAtPrice: string
  durationMinutes: string
  imageUrlsText: string
  isActive: boolean
}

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
  currency,
  defaultType,
  offeringLabel,
  canEdit,
  initialOfferings,
}: CatalogClientProps) {
  const router = useRouter()
  const [offerings, setOfferings] = useState<SerializedOffering[]>(initialOfferings)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')
  const [modalOpen, setModalOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)

  const emptyForm = (): OfferingFormState => ({
    type: defaultType,
    name: '',
    description: '',
    price: '',
    compareAtPrice: '',
    durationMinutes: '',
    imageUrlsText: '',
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

  const openEdit = (item: SerializedOffering) => {
    setForm({
      id: item.id,
      type: item.type,
      name: item.name,
      description: item.description || '',
      price: String(item.price),
      compareAtPrice: item.compareAtPrice !== null ? String(item.compareAtPrice) : '',
      durationMinutes: item.durationMinutes !== null ? String(item.durationMinutes) : '',
      imageUrlsText: item.imageUrls.join('\n'),
      isActive: item.isActive,
    })
    setModalOpen(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const imageUrls = form.imageUrlsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)

      const payload = {
        type: form.type,
        name: form.name.trim(),
        description: form.description.trim() || null,
        price: form.price,
        compareAtPrice: form.compareAtPrice.trim() || null,
        durationMinutes: form.type === 'SERVICE' ? form.durationMinutes.trim() || null : null,
        imageUrls,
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

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-400">
            Catálogo de {businessName}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-white mt-1">{capitalizedPlural}</h1>
          <p className="text-sm text-zinc-400 mt-1 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
            La Vendedora IA de WhatsApp cotiza usando únicamente lo que esté activo aquí.
          </p>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-sm font-semibold shadow-lg shadow-cyan-500/20 cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            Agregar {offeringLabel.singular}
          </button>
        )}
      </div>

      {/* Filtros */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Buscar en ${offeringLabel.plural}...`}
            className="w-full rounded-xl bg-white/[0.03] border border-white/10 pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-cyan-400/60"
          />
        </div>
        <div className="flex rounded-xl bg-white/[0.03] border border-white/10 p-1">
          {(
            [
              { key: 'all', label: `Todos (${offerings.length})` },
              { key: 'active', label: `Activos (${offerings.filter((o) => o.isActive).length})` },
              { key: 'inactive', label: 'Pausados' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                statusFilter === tab.key
                  ? 'bg-cyan-500/20 text-cyan-300'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Lista / Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] p-12 text-center space-y-3">
          <Package className="w-10 h-10 text-zinc-600 mx-auto" />
          <p className="text-base font-semibold text-white">
            {offerings.length === 0
              ? `Aún no tienes ${offeringLabel.plural} en tu catálogo`
              : 'Sin resultados para tu búsqueda'}
          </p>
          <p className="text-xs text-zinc-400 max-w-md mx-auto">
            Agrega precios, descripciones y fotos reales para que tu equipo y la Vendedora IA respondan con precisión.
          </p>
          {canEdit && offerings.length === 0 && (
            <button
              type="button"
              onClick={openCreate}
              className="mt-2 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black text-xs font-bold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Crear primer {offeringLabel.singular}
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((item) => (
            <article
              key={item.id}
              className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 transition-all ${
                item.isActive
                  ? 'bg-white/[0.03] border-white/10 hover:border-white/20'
                  : 'bg-black/30 border-white/5 opacity-65'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                      item.type === 'SERVICE'
                        ? 'bg-purple-500/15 text-purple-300 border-purple-500/30'
                        : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                    }`}
                  >
                    {item.type === 'SERVICE' ? (
                      <Wrench className="w-3 h-3" />
                    ) : (
                      <Package className="w-3 h-3" />
                    )}
                    {item.type === 'SERVICE' ? 'Servicio' : 'Producto'}
                  </span>
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                      item.isActive
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-zinc-800 text-zinc-400'
                    }`}
                  >
                    {item.isActive ? 'Activo' : 'Pausado'}
                  </span>
                </div>

                <div>
                  <h2 className="text-base font-bold text-white leading-snug">{item.name}</h2>
                  {item.description && (
                    <p className="mt-1.5 text-xs text-zinc-400 line-clamp-3 leading-relaxed">
                      {item.description}
                    </p>
                  )}
                </div>

                <div className="flex items-baseline gap-2.5 pt-1">
                  <span className="text-xl font-black text-white">
                    {formatMoney(item.price, currency)}
                  </span>
                  {item.compareAtPrice !== null && item.compareAtPrice > item.price && (
                    <span className="text-xs text-zinc-500 line-through">
                      {formatMoney(item.compareAtPrice, currency)}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-400">
                  {item.durationMinutes && (
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-purple-400" />
                      {item.durationMinutes} min
                    </span>
                  )}
                  {item.imageUrls.length > 0 && (
                    <span className="inline-flex items-center gap-1">
                      <ImageIcon className="w-3.5 h-3.5 text-cyan-400" />
                      {item.imageUrls.length} foto{item.imageUrls.length > 1 ? 's' : ''}
                    </span>
                  )}
                </div>
              </div>

              {canEdit && (
                <div className="flex items-center justify-between pt-3 border-t border-white/10">
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => handleToggleActive(item)}
                    className="inline-flex items-center gap-1.5 text-xs text-zinc-300 hover:text-white cursor-pointer disabled:opacity-50"
                  >
                    {item.isActive ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5 text-zinc-400" />
                        Pausar
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5 text-emerald-400" />
                        Activar
                      </>
                    )}
                  </button>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      className="p-2 rounded-lg text-zinc-400 hover:text-cyan-300 hover:bg-white/5 cursor-pointer"
                      title="Editar"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => handleDelete(item)}
                      className="p-2 rounded-lg text-zinc-400 hover:text-red-400 hover:bg-red-500/10 cursor-pointer disabled:opacity-50"
                      title="Eliminar"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {/* Modal Crear / Editar */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#0b0b10] p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">
                {form.id ? `Editar ${offeringLabel.singular}` : `Nuevo ${offeringLabel.singular}`}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-zinc-400 hover:text-white rounded-lg hover:bg-white/5 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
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
                    className={`py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                      form.type === opt.value
                        ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40'
                        : 'bg-white/[0.03] text-zinc-400 border-white/10'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                  Nombre *
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="Ej. Paquete Premium, Limpieza Dental..."
                  className="w-full rounded-xl bg-black/50 border border-white/15 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400/60"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                    Precio ({currency}) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={form.price}
                    onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
                    placeholder="0.00"
                    className="w-full rounded-xl bg-black/50 border border-white/15 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400/60"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                    Precio de referencia
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.compareAtPrice}
                    onChange={(e) => setForm((f) => ({ ...f, compareAtPrice: e.target.value }))}
                    placeholder="Opcional"
                    className="w-full rounded-xl bg-black/50 border border-white/15 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400/60"
                  />
                </div>
              </div>

              {form.type === 'SERVICE' && (
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                    Duración estimada (minutos)
                  </label>
                  <input
                    type="number"
                    min="5"
                    max="1440"
                    value={form.durationMinutes}
                    onChange={(e) => setForm((f) => ({ ...f, durationMinutes: e.target.value }))}
                    placeholder="Ej. 45"
                    className="w-full rounded-xl bg-black/50 border border-white/15 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400/60"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                  Descripción / qué incluye
                </label>
                <textarea
                  rows={3}
                  maxLength={2000}
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="Incluye especificaciones, garantía o beneficios clave para la Vendedora IA."
                  className="w-full rounded-xl bg-black/50 border border-white/15 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400/60 resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                  URLs de fotos (una por línea, opcional)
                </label>
                <textarea
                  rows={2}
                  value={form.imageUrlsText}
                  onChange={(e) => setForm((f) => ({ ...f, imageUrlsText: e.target.value }))}
                  placeholder="https://..."
                  className="w-full rounded-xl bg-black/50 border border-white/15 px-3.5 py-2 text-xs text-white font-mono focus:outline-none focus:border-cyan-400/60 resize-none"
                />
              </div>

              <label className="flex items-center gap-2.5 text-xs text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
                  className="rounded border-white/20 accent-cyan-500"
                />
                Visible y disponible para ventas / IA
              </label>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-white/15 text-xs font-medium text-zinc-300 hover:bg-white/5 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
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
