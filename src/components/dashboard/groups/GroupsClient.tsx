'use client'

import { useState, type CSSProperties } from 'react'
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Store,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import {
  DAY_KEYS,
  DAY_LABELS,
  type DayKey,
  type FacebookGroup,
  type GroupOfferingOption,
  type GroupScheduleEvaluation,
  type MarketplaceDailyListing,
  type SuggestedFacebookGroup,
} from '@/lib/groups/groups'

export interface GroupsDashboardClientData {
  business: {
    name: string
    slug: string
    currency: string
    timezone: string
  }
  groups: FacebookGroup[]
  schedule: GroupScheduleEvaluation
  suggestedGroups: SuggestedFacebookGroup[]
  postIdeas: string[]
  offerings: GroupOfferingOption[]
  marketplaceDaily: MarketplaceDailyListing | null
}

interface GroupsClientProps {
  initialData: GroupsDashboardClientData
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

function formatShortDate(iso: string, timezone: string): string {
  try {
    return new Intl.DateTimeFormat('es-MX', {
      timeZone: timezone,
      day: 'numeric',
      month: 'short',
    }).format(new Date(iso))
  } catch {
    return iso.slice(0, 10)
  }
}

async function downloadImages(urls: string[], prefix: string): Promise<number> {
  let count = 0
  for (let i = 0; i < urls.length; i++) {
    const url = urls[i]
    try {
      const res = await fetch(url)
      if (!res.ok) throw new Error('fetch failed')
      const blob = await res.blob()
      const objectUrl = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = objectUrl
      a.download = `${prefix}-foto-${i + 1}.jpg`
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500)
      count += 1
    } catch {
      window.open(url, '_blank', 'noopener,noreferrer')
      count += 1
    }
  }
  return count
}

export function GroupsClient({ initialData }: GroupsClientProps) {
  const [data, setData] = useState<GroupsDashboardClientData>(initialData)
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)

  const [draftsByGroup, setDraftsByGroup] = useState<Record<string, string>>({})
  const [offeringByGroup, setOfferingByGroup] = useState<Record<string, string>>({})
  const [busyGroupId, setBusyGroupId] = useState<string | null>(null)
  const [generatingGroupId, setGeneratingGroupId] = useState<string | null>(null)

  const [mpOfferingId, setMpOfferingId] = useState<string>(
    initialData.marketplaceDaily?.offeringId ?? initialData.offerings[0]?.id ?? ''
  )
  const [mpTitle, setMpTitle] = useState<string>(initialData.marketplaceDaily?.title ?? '')
  const [mpPrice, setMpPrice] = useState<number | null>(
    initialData.marketplaceDaily?.price ?? null
  )
  const [mpDescription, setMpDescription] = useState<string>(
    initialData.marketplaceDaily?.description ?? ''
  )
  const [mpImages, setMpImages] = useState<string[]>(
    initialData.marketplaceDaily?.imageUrls ?? []
  )
  const [mpBusy, setMpBusy] = useState(false)

  const [showAddForm, setShowAddForm] = useState(initialData.groups.length === 0)
  const [newName, setNewName] = useState('')
  const [newUrl, setNewUrl] = useState('')
  const [newDays, setNewDays] = useState<DayKey[]>([...DAY_KEYS])
  const [newAllowsLinks, setNewAllowsLinks] = useState(true)
  const [newNotes, setNewNotes] = useState('')
  const [savingGroup, setSavingGroup] = useState(false)

  const copyToClipboard = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKey(key)
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000)
    } catch {
      setFeedback({ kind: 'error', text: 'No se pudo copiar al portapapeles.' })
    }
  }

  const toggleNewDay = (day: DayKey) => {
    setNewDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    )
  }

  const handleAddGroup = async (e: React.FormEvent) => {
    e.preventDefault()
    if (newDays.length === 0) {
      setFeedback({ kind: 'error', text: 'Selecciona al menos un día permitido para publicar.' })
      return
    }
    setSavingGroup(true)
    setFeedback(null)
    try {
      const res = await fetch('/api/groups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newName.trim(),
          url: newUrl.trim(),
          allowedDays: newDays,
          allowsLinks: newAllowsLinks,
          notes: newNotes.trim() || null,
        }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) {
        setFeedback({ kind: 'error', text: json?.error || 'No se pudo guardar el grupo.' })
        return
      }
      setData(json.state)
      setNewName('')
      setNewUrl('')
      setNewNotes('')
      setNewDays([...DAY_KEYS])
      setNewAllowsLinks(true)
      setShowAddForm(false)
      setFeedback({ kind: 'ok', text: 'Grupo guardado en tu lista.' })
    } catch {
      setFeedback({ kind: 'error', text: 'Error de conexión al guardar el grupo.' })
    } finally {
      setSavingGroup(false)
    }
  }

  const handleDeleteGroup = async (group: FacebookGroup) => {
    if (!window.confirm(`¿Quitar "${group.name}" de tus grupos?`)) return
    setBusyGroupId(group.id)
    setFeedback(null)
    try {
      const res = await fetch(`/api/groups/${group.id}`, { method: 'DELETE' })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) {
        setFeedback({ kind: 'error', text: json?.error || 'No se pudo eliminar el grupo.' })
        return
      }
      setData(json.state)
      setFeedback({ kind: 'ok', text: 'Grupo eliminado.' })
    } catch {
      setFeedback({ kind: 'error', text: 'Error de conexión.' })
    } finally {
      setBusyGroupId(null)
    }
  }

  const handleGenerateForGroup = async (group: FacebookGroup) => {
    setGeneratingGroupId(group.id)
    setFeedback(null)
    try {
      const selectedOfferingId = offeringByGroup[group.id] || data.offerings[0]?.id || null
      const res = await fetch(`/api/groups/${group.id}/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ offeringId: selectedOfferingId }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) {
        setFeedback({ kind: 'error', text: json?.error || 'No se pudo generar el texto.' })
        return
      }
      setDraftsByGroup((prev) => ({ ...prev, [group.id]: json.text }))
      setFeedback({ kind: 'ok', text: `Texto listo para ${group.name}.` })
    } catch {
      setFeedback({ kind: 'error', text: 'Error de conexión al generar texto.' })
    } finally {
      setGeneratingGroupId(null)
    }
  }

  const handleMarkGroupPublished = async (group: FacebookGroup) => {
    const text = (draftsByGroup[group.id] ?? '').trim()
    if (!text) {
      setFeedback({
        kind: 'error',
        text: 'Genera o escribe primero el texto que publicaste en este grupo.',
      })
      return
    }
    setBusyGroupId(group.id)
    setFeedback(null)
    try {
      const selectedOfferingId = offeringByGroup[group.id] || data.offerings[0]?.id || null
      const res = await fetch(`/api/groups/${group.id}/publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, offeringId: selectedOfferingId }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) {
        setFeedback({ kind: 'error', text: json?.error || 'No se pudo registrar la publicación.' })
        return
      }
      setData(json.state)
      setDraftsByGroup((prev) => {
        const next = { ...prev }
        delete next[group.id]
        return next
      })
      setFeedback({
        kind: 'ok',
        text: `Registrado en ${group.name}. No volveremos a sugerirlo hasta dentro de 3 días.`,
      })
    } catch {
      setFeedback({ kind: 'error', text: 'Error de conexión.' })
    } finally {
      setBusyGroupId(null)
    }
  }

  const handleSelectMarketplaceOffering = (offeringId: string) => {
    setMpOfferingId(offeringId)
    const found = data.offerings.find((o) => o.id === offeringId)
    if (!found) return
    setMpTitle(found.name.slice(0, 120))
    setMpPrice(found.price)
    setMpDescription(
      [
        found.description?.trim() || `${found.name} disponible en ${data.business.name}.`,
        `Precio: $${found.price} ${data.business.currency}.`,
        'Escríbeme por mensaje para confirmar disponibilidad y entrega.',
      ].join('\n\n')
    )
    setMpImages(found.imageUrls)
  }

  const handleGenerateMarketplace = async () => {
    setMpBusy(true)
    setFeedback(null)
    try {
      const res = await fetch('/api/groups/marketplace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'generate',
          offeringId: mpOfferingId || null,
        }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) {
        setFeedback({
          kind: 'error',
          text: json?.error || 'No se pudo mejorar el texto de Marketplace.',
        })
        return
      }
      setMpTitle(json.title)
      setMpPrice(json.price)
      setMpDescription(json.description)
      setMpImages(json.imageUrls ?? [])
      setFeedback({ kind: 'ok', text: 'Publicación de Marketplace lista para copiar.' })
    } catch {
      setFeedback({ kind: 'error', text: 'Error de conexión.' })
    } finally {
      setMpBusy(false)
    }
  }

  const handleMarkMarketplacePublished = async () => {
    if (!mpTitle.trim() || !mpDescription.trim()) {
      setFeedback({ kind: 'error', text: 'Escribe título y descripción antes de marcar publicado.' })
      return
    }
    setMpBusy(true)
    setFeedback(null)
    try {
      const res = await fetch('/api/groups/marketplace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'mark_published',
          offeringId: mpOfferingId || null,
          title: mpTitle.trim(),
          description: mpDescription.trim(),
        }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) {
        setFeedback({ kind: 'error', text: json?.error || 'No se pudo registrar.' })
        return
      }
      setData(json.state)
      setFeedback({ kind: 'ok', text: 'Publicación de Marketplace registrada hoy.' })
    } catch {
      setFeedback({ kind: 'error', text: 'Error de conexión.' })
    } finally {
      setMpBusy(false)
    }
  }

  const photosForGroup = (groupId: string): string[] => {
    const selectedId = offeringByGroup[groupId] || data.offerings[0]?.id
    const offering = data.offerings.find((o) => o.id === selectedId)
    return offering?.imageUrls ?? []
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm text-muted">Publicación guiada sin bloqueos</p>
          <h1 className="line-clamp-2 font-display text-[clamp(26px,8vw,38px)] font-extrabold leading-tight tracking-[-0.035em] text-foreground">
            Grupos de Facebook y Marketplace
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Te decimos cada día en qué grupos publicar sin repetir en menos de 3 días ni copiar textos.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddForm((v) => !v)}
          className={
            showAddForm
              ? 'bz-press inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full border border-line bg-raised px-5 text-sm font-bold text-foreground'
              : 'bz-press inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-foreground px-6 text-sm font-extrabold text-background'
          }
        >
          {showAddForm ? <X className="size-4" aria-hidden /> : <Plus className="size-4" aria-hidden />}
          {showAddForm ? 'Cerrar formulario' : 'Agregar grupo'}
        </button>
      </header>

      {feedback && (
        <div
          className="bz-tint rounded-[20px] px-4 py-3 text-sm font-semibold"
          style={
            {
              '--c': feedback.kind === 'error' ? '#ff5fa2' : '#5eead4',
            } as CSSProperties
          }
        >
          {feedback.text}
        </div>
      )}

      {/* Formulario para agregar grupo */}
      {showAddForm && (
        <section className="bz-enter space-y-4 rounded-[28px] border border-line bg-surface/90 p-[18px] sm:p-6">
          <h2 className="font-display text-xl font-extrabold text-foreground">
            Guardar un grupo de Facebook
          </h2>
          <form onSubmit={(e) => void handleAddGroup(e)} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="block text-sm font-bold text-foreground">Nombre del grupo</span>
                <input
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ej. Compra y Venta de Libros Tlaxcala"
                  className={INPUT_CLASS}
                />
              </label>
              <label className="block space-y-1.5">
                <span className="block text-sm font-bold text-foreground">Enlace del grupo</span>
                <input
                  required
                  type="url"
                  value={newUrl}
                  onChange={(e) => setNewUrl(e.target.value)}
                  placeholder="https://www.facebook.com/groups/..."
                  className={INPUT_CLASS}
                />
              </label>
            </div>

            <div className="space-y-2">
              <span className="block text-sm font-bold text-foreground">
                Días en que el grupo permite publicar
              </span>
              <div className="flex flex-wrap gap-2">
                {DAY_KEYS.map((day) => {
                  const active = newDays.includes(day)
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleNewDay(day)}
                      className={`bz-press min-h-11 min-w-12 cursor-pointer rounded-full border px-3.5 text-xs font-bold transition-colors ${
                        active
                          ? 'border-transparent bg-foreground text-background'
                          : 'border-line bg-raised text-muted hover:text-foreground'
                      }`}
                    >
                      {DAY_LABELS[day]}
                    </button>
                  )
                })}
              </div>
            </div>

            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium text-foreground">
              <input
                type="checkbox"
                checked={newAllowsLinks}
                onChange={(e) => setNewAllowsLinks(e.target.checked)}
                className="size-5 rounded border-line accent-accent"
              />
              <span>Este grupo acepta enlaces en las publicaciones</span>
            </label>

            <label className="block space-y-1.5">
              <span className="block text-sm font-bold text-foreground">
                Reglas o notas del grupo (opcional)
              </span>
              <input
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder="Ej. Poner precio obligatorio en la publicación"
                className={INPUT_CLASS}
              />
            </label>

            <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="bz-press inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full border border-line bg-raised px-5 text-sm font-bold text-foreground"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingGroup}
                className="bz-press inline-flex min-h-12 cursor-pointer items-center justify-center rounded-full bg-foreground px-6 text-sm font-extrabold text-background disabled:opacity-40"
              >
                {savingGroup ? 'Guardando...' : 'Guardar grupo'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* 1. A qué grupos toca publicar hoy */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-2xl font-extrabold text-foreground">
              Te toca publicar hoy ({DAY_LABELS[data.schedule.todayKey]})
            </h2>
            <p className="text-sm text-muted">
              Solo aparecen grupos que permiten publicar hoy y en los que no has publicado en al menos 3 días.
            </p>
          </div>
          <span
            className="bz-tint rounded-full px-3.5 py-1 text-xs font-bold"
            style={
              {
                '--c': data.schedule.dueToday.length > 0 ? '#eba463' : '#b9a4ff',
              } as CSSProperties
            }
          >
            {data.schedule.dueToday.length}{' '}
            {data.schedule.dueToday.length === 1 ? 'grupo listo' : 'grupos listos'}
          </span>
        </div>

        {data.groups.length === 0 ? (
          <section className="rounded-[28px] border border-dashed border-line bg-surface/90 px-6 py-12 text-center">
            <div
              className="bz-tint mx-auto mb-3 grid size-14 place-items-center rounded-[20px]"
              style={{ '--c': '#b9a4ff' } as CSSProperties}
            >
              <Users className="size-7" aria-hidden />
            </div>
            <p className="font-display text-xl font-extrabold text-foreground">
              Todavía no guardas tus grupos de Facebook
            </p>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted">
              Agrega los grupos donde vendes (o usa las sugerencias de búsqueda de abajo) para organizar tus publicaciones diarias.
            </p>
            <button
              type="button"
              onClick={() => setShowAddForm(true)}
              className="bz-press mt-6 inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-foreground px-6 text-sm font-extrabold text-background"
            >
              <Plus className="size-4" aria-hidden />
              Agregar mi primer grupo
            </button>
          </section>
        ) : data.schedule.dueToday.length === 0 ? (
          <section className="rounded-[28px] border border-line bg-tile-teal p-6 text-center text-tile-teal-ink">
            <p className="font-display text-lg font-extrabold">Al día por hoy en grupos</p>
            <p className="mt-1 text-sm opacity-85">
              Todos tus grupos ya fueron publicados en los últimos 3 días o corresponden a otro día de la semana.
            </p>
          </section>
        ) : (
          <div className="bz-stagger space-y-4">
            {data.schedule.dueToday.map((group) => {
              const draft = draftsByGroup[group.id] ?? ''
              const photos = photosForGroup(group.id)
              const isGenerating = generatingGroupId === group.id
              const isBusy = busyGroupId === group.id

              return (
                <article
                  key={group.id}
                  className="space-y-4 rounded-[28px] border border-line bg-surface/90 p-[18px] sm:p-6"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="break-words font-display text-xl font-extrabold text-foreground">
                        {group.name}
                      </h3>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <span
                          className="bz-tint rounded-full px-3 py-0.5 text-xs font-bold"
                          style={{ '--c': group.allowsLinks ? '#5eead4' : '#ffd36b' } as CSSProperties}
                        >
                          {group.allowsLinks ? 'Acepta enlaces' : 'Sin enlaces'}
                        </span>
                        <span className="rounded-full border border-line bg-raised px-3 py-0.5 text-xs font-semibold text-muted">
                          {group.lastPostedAt
                            ? `Última vez: ${formatShortDate(group.lastPostedAt, data.business.timezone)}`
                            : 'Primera publicación'}
                        </span>
                      </div>
                      {group.notes && <p className="mt-1.5 text-xs text-muted">{group.notes}</p>}
                    </div>

                    <a
                      href={group.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="bz-press inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-line bg-raised px-4 text-xs font-bold text-foreground"
                    >
                      <ExternalLink className="size-4" aria-hidden />
                      Abrir grupo
                    </a>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
                    {data.offerings.length > 0 && (
                      <select
                        aria-label={`Producto para ${group.name}`}
                        value={offeringByGroup[group.id] ?? data.offerings[0]?.id ?? ''}
                        onChange={(e) =>
                          setOfferingByGroup((prev) => ({ ...prev, [group.id]: e.target.value }))
                        }
                        className={INPUT_CLASS}
                      >
                        {data.offerings.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.name} ({formatMoney(o.price, data.business.currency)})
                          </option>
                        ))}
                      </select>
                    )}

                    <button
                      type="button"
                      disabled={isGenerating || isBusy}
                      onClick={() => void handleGenerateForGroup(group)}
                      className="bz-tint bz-press inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full px-5 text-xs font-bold disabled:opacity-40 sm:w-auto"
                      style={{ '--c': '#b9a4ff' } as CSSProperties}
                    >
                      {isGenerating ? (
                        <>
                          <Loader2 className="size-4 animate-spin" aria-hidden />
                          Generando...
                        </>
                      ) : (
                        <>
                          <Sparkles className="size-4" aria-hidden />
                          Generar texto con IA (1 crédito)
                        </>
                      )}
                    </button>
                  </div>

                  <textarea
                    rows={4}
                    value={draft}
                    onChange={(e) =>
                      setDraftsByGroup((prev) => ({ ...prev, [group.id]: e.target.value }))
                    }
                    placeholder="Genera un texto variado con IA o escribe aquí lo que vas a publicar en este grupo..."
                    aria-label={`Texto para ${group.name}`}
                    className={`${INPUT_CLASS} min-h-28`}
                  />

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    <button
                      type="button"
                      disabled={!draft.trim()}
                      onClick={() => void copyToClipboard(`grp-${group.id}`, draft)}
                      className="bz-press inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full border border-line bg-raised px-4 text-xs font-bold text-foreground disabled:opacity-40"
                    >
                      {copiedKey === `grp-${group.id}` ? (
                        <>
                          <Check className="size-4 text-accent" aria-hidden />
                          Texto copiado
                        </>
                      ) : (
                        <>
                          <Copy className="size-4" aria-hidden />
                          Copiar texto
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={photos.length === 0}
                      onClick={() => void downloadImages(photos, 'grupo')}
                      className="bz-press inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full border border-line bg-raised px-4 text-xs font-bold text-foreground disabled:opacity-40"
                    >
                      <Download className="size-4" aria-hidden />
                      {photos.length > 0 ? `Descargar fotos (${photos.length})` : 'Sin fotos'}
                    </button>

                    <a
                      href={group.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="bz-press inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-full border border-line bg-raised px-4 text-xs font-bold text-foreground"
                    >
                      <ExternalLink className="size-4" aria-hidden />
                      Abrir grupo
                    </a>

                    <button
                      type="button"
                      disabled={isBusy || !draft.trim()}
                      onClick={() => void handleMarkGroupPublished(group)}
                      className="bz-press inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full bg-foreground px-4 text-xs font-extrabold text-background disabled:opacity-40"
                    >
                      <CheckCircle2 className="size-4" aria-hidden />
                      {isBusy ? 'Guardando...' : 'Ya publiqué'}
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>

      {/* 2. Publicación del día para Marketplace */}
      <section id="marketplace" className="scroll-mt-6 space-y-4 rounded-[28px] border border-line bg-surface/90 p-[18px] sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
          <div className="flex min-w-0 items-start gap-3">
            <span
              className="bz-tint grid size-11 shrink-0 place-items-center rounded-[16px]"
              style={{ '--c': '#eba463' } as CSSProperties}
            >
              <Store className="size-5" aria-hidden />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-xl font-extrabold text-foreground">
                Publicación del día para Marketplace
              </h2>
              <p className="mt-0.5 text-sm text-muted">
                Título, precio, descripción y fotos listos para copiar y pegar en Facebook Marketplace.
              </p>
            </div>
          </div>
          {data.marketplaceDaily?.alreadyPublishedToday && (
            <span
              className="bz-tint rounded-full px-3.5 py-1 text-xs font-bold"
              style={{ '--c': '#5eead4' } as CSSProperties}
            >
              Ya publicado hoy
            </span>
          )}
        </div>

        {data.offerings.length === 0 ? (
          <p className="text-sm text-muted">
            Agrega productos activos en tu catálogo para preparar tu publicación diaria de Marketplace.
          </p>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
              <select
                aria-label="Producto para Marketplace"
                value={mpOfferingId}
                onChange={(e) => handleSelectMarketplaceOffering(e.target.value)}
                className={INPUT_CLASS}
              >
                {data.offerings.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name} ({formatMoney(o.price, data.business.currency)})
                  </option>
                ))}
              </select>

              <button
                type="button"
                disabled={mpBusy}
                onClick={() => void handleGenerateMarketplace()}
                className="bz-tint bz-press inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full px-5 text-xs font-bold disabled:opacity-40 sm:w-auto"
                style={{ '--c': '#b9a4ff' } as CSSProperties}
              >
                {mpBusy ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                    Generando...
                  </>
                ) : (
                  <>
                    <Sparkles className="size-4" aria-hidden />
                    Mejorar con IA (1 crédito)
                  </>
                )}
              </button>
            </div>

            {mpImages.length > 0 && (
              <div className="flex gap-2.5 overflow-x-auto pb-1">
                {mpImages.map((url, idx) => (
                  <div
                    key={`${url}-${idx}`}
                    className="size-20 shrink-0 overflow-hidden rounded-[16px] border border-line bg-raised"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt={`Foto ${idx + 1}`} className="h-full w-full object-cover" />
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_180px]">
              <label className="block space-y-1.5">
                <span className="block text-xs font-bold text-muted">Título para Marketplace</span>
                <input
                  value={mpTitle}
                  onChange={(e) => setMpTitle(e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>
              <label className="block space-y-1.5">
                <span className="block text-xs font-bold text-muted">
                  Precio ({data.business.currency})
                </span>
                <input
                  readOnly
                  value={mpPrice !== null ? formatMoney(mpPrice, data.business.currency) : ''}
                  className={INPUT_CLASS}
                />
              </label>
            </div>

            <label className="block space-y-1.5">
              <span className="block text-xs font-bold text-muted">Descripción lista para copiar</span>
              <textarea
                rows={4}
                value={mpDescription}
                onChange={(e) => setMpDescription(e.target.value)}
                className={`${INPUT_CLASS} min-h-28`}
              />
            </label>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
              <button
                type="button"
                disabled={!mpTitle.trim()}
                onClick={() => void copyToClipboard('mp-title', mpTitle)}
                className="bz-press inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full border border-line bg-raised px-3 text-xs font-bold text-foreground disabled:opacity-40"
              >
                {copiedKey === 'mp-title' ? (
                  <Check className="size-4 text-accent" aria-hidden />
                ) : (
                  <Copy className="size-4" aria-hidden />
                )}
                {copiedKey === 'mp-title' ? 'Copiado' : 'Copiar título'}
              </button>

              <button
                type="button"
                disabled={!mpDescription.trim()}
                onClick={() => void copyToClipboard('mp-desc', mpDescription)}
                className="bz-press inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full border border-line bg-raised px-3 text-xs font-bold text-foreground disabled:opacity-40"
              >
                {copiedKey === 'mp-desc' ? (
                  <Check className="size-4 text-accent" aria-hidden />
                ) : (
                  <Copy className="size-4" aria-hidden />
                )}
                {copiedKey === 'mp-desc' ? 'Copiado' : 'Copiar texto'}
              </button>

              <button
                type="button"
                disabled={mpImages.length === 0}
                onClick={() => void downloadImages(mpImages, 'marketplace')}
                className="bz-press inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full border border-line bg-raised px-3 text-xs font-bold text-foreground disabled:opacity-40"
              >
                <Download className="size-4" aria-hidden />
                {mpImages.length > 0 ? `Fotos (${mpImages.length})` : 'Sin fotos'}
              </button>

              <a
                href="https://www.facebook.com/marketplace/create/item"
                target="_blank"
                rel="noopener noreferrer"
                className="bz-press inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-full border border-line bg-raised px-3 text-xs font-bold text-foreground"
              >
                <ExternalLink className="size-4" aria-hidden />
                Marketplace
              </a>

              <button
                type="button"
                disabled={mpBusy || !mpTitle.trim() || !mpDescription.trim()}
                onClick={() => void handleMarkMarketplacePublished()}
                className="bz-press inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full bg-foreground px-3 text-xs font-extrabold text-background disabled:opacity-40"
              >
                <CheckCircle2 className="size-4" aria-hidden />
                Ya publiqué
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 3. Grupos sugeridos */}
      {data.suggestedGroups.length > 0 && (
        <section className="space-y-4 rounded-[28px] border border-line bg-surface/90 p-[18px] sm:p-6">
          <div>
            <h2 className="flex items-center gap-2 font-display text-xl font-extrabold text-foreground">
              <Search className="size-5 shrink-0 text-accent" aria-hidden />
              Grupos sugeridos para buscar y unirte
            </h2>
            <p className="mt-1 text-sm text-muted">
              Ábrelos en Facebook, únete manualmente y luego guarda el enlace aquí arriba.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {data.suggestedGroups.map((sg) => (
              <div
                key={sg.label}
                className="flex flex-col justify-between gap-3 rounded-[22px] border border-line bg-raised p-4"
              >
                <p className="break-words font-display text-sm font-bold text-foreground">
                  {sg.label}
                </p>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={sg.searchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="bz-press inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full border border-line bg-surface px-3.5 text-xs font-bold text-foreground"
                  >
                    <ExternalLink className="size-4" aria-hidden />
                    Buscar en Facebook
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      setNewName(sg.label)
                      setNewUrl(sg.searchUrl)
                      setShowAddForm(true)
                      window.scrollTo({ top: 0, behavior: 'smooth' })
                    }}
                    className="bz-press inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-full bg-foreground px-3.5 text-xs font-extrabold text-background"
                  >
                    Guardar grupo
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 4. Todos mis grupos */}
      {data.groups.length > 0 && (
        <section className="space-y-4 rounded-[28px] border border-line bg-surface/90 p-[18px] sm:p-6">
          <h2 className="flex items-center gap-2 font-display text-xl font-extrabold text-foreground">
            <Users className="size-5 shrink-0 text-accent" aria-hidden />
            Mis grupos guardados ({data.groups.length})
          </h2>

          <div className="space-y-3">
            {data.groups.map((group) => {
              const waitingInfo = data.schedule.waiting.find((w) => w.group.id === group.id)
              return (
                <div
                  key={group.id}
                  className="flex flex-col gap-3 rounded-[22px] border border-line bg-raised p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1.5">
                    <p className="break-words font-display text-base font-bold text-foreground">
                      {group.name}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                      <span
                        className="bz-tint rounded-full px-2.5 py-0.5 text-xs font-bold"
                        style={{ '--c': waitingInfo ? '#b9a4ff' : '#5eead4' } as CSSProperties}
                      >
                        {waitingInfo ? waitingInfo.reason : 'Toca hoy'}
                      </span>
                      <span
                        className="bz-tint rounded-full px-2.5 py-0.5 text-xs font-bold"
                        style={{ '--c': group.allowsLinks ? '#eba463' : '#ffd36b' } as CSSProperties}
                      >
                        {group.allowsLinks ? 'Con enlaces' : 'Sin enlaces'}
                      </span>
                      <span>Días: {group.allowedDays.map((d) => DAY_LABELS[d]).join(', ')}</span>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <a
                      href={group.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="bz-press inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-surface px-4 text-xs font-bold text-foreground"
                    >
                      <ExternalLink className="size-4" aria-hidden />
                      Abrir
                    </a>
                    <button
                      type="button"
                      disabled={busyGroupId === group.id}
                      onClick={() => void handleDeleteGroup(group)}
                      aria-label={`Eliminar ${group.name}`}
                      className="bz-tint bz-press inline-flex size-11 cursor-pointer items-center justify-center rounded-full disabled:opacity-40"
                      style={{ '--c': '#ff5fa2' } as CSSProperties}
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}
    </div>
  )
}
