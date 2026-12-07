'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import {
  Camera,
  Check,
  Loader2,
  Send,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import {
  fileToResizedBase64,
  uploadProductImageFile,
} from '@/lib/catalog/client-image-resize'
import type { SerializedOffering } from '@/lib/catalog/offerings'
import type {
  AssistantChatTurn,
  AssistantItemDraft,
  CommonProductInfo,
} from '@/lib/product-assistant/product-assistant'

interface ProductAssistantModalProps {
  currency: string
  onClose: () => void
  onSaved: (offerings: SerializedOffering[]) => void
}

interface PendingPhoto {
  id: string
  imageUrl: string
  base64: string
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp'
}

const MAX_PHOTOS = 6

const INPUT_CLASS =
  'min-h-11 w-full rounded-[16px] border border-line bg-surface px-3.5 py-2 text-base text-foreground placeholder:text-muted focus:border-accent focus:outline-none sm:text-sm'

export function ProductAssistantModal({
  currency,
  onClose,
  onSaved,
}: ProductAssistantModalProps) {
  const [step, setStep] = useState<'upload' | 'review'>('upload')
  const [photos, setPhotos] = useState<PendingPhoto[]>([])
  const [ownerNote, setOwnerNote] = useState('')
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [analyzing, setAnalyzing] = useState(false)
  const [elapsed, setElapsed] = useState(0)

  useEffect(() => {
    if (!analyzing) return
    const started = Date.now()
    const id = setInterval(() => setElapsed(Math.round((Date.now() - started) / 1000)), 1000)
    return () => {
      clearInterval(id)
      setElapsed(0)
    }
  }, [analyzing])

  const [items, setItems] = useState<AssistantItemDraft[]>([])
  const [commonInfo, setCommonInfo] = useState<CommonProductInfo>({})
  const [chatHistory, setChatHistory] = useState<AssistantChatTurn[]>([])
  const [missingFields, setMissingFields] = useState<string[]>([])
  const [chatDraft, setChatDraft] = useState('')
  const [chatSending, setChatSending] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const galleryRef = useRef<HTMLInputElement | null>(null)
  const cameraRef = useRef<HTMLInputElement | null>(null)

  const handleSelectPhotos = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList)
    if (files.length === 0) return

    const remaining = Math.max(0, MAX_PHOTOS - photos.length)
    if (remaining === 0) {
      setError(`Puedes subir máximo ${MAX_PHOTOS} fotos por análisis.`)
      return
    }

    setError(null)
    setUploadingPhoto(true)
    const batch = files.slice(0, remaining)
    const added: PendingPhoto[] = []

    for (const file of batch) {
      try {
        const [uploaded, encoded] = await Promise.all([
          uploadProductImageFile(file),
          fileToResizedBase64(file),
        ])
        added.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          imageUrl: uploaded.url,
          base64: encoded.base64,
          mimeType: encoded.mimeType,
        })
      } catch (err) {
        setError(err instanceof Error ? err.message : 'No se pudo preparar una de las fotos.')
      }
    }

    if (added.length > 0) {
      setPhotos((prev) => [...prev, ...added].slice(0, MAX_PHOTOS))
    }
    setUploadingPhoto(false)
  }

  const handleAnalyze = async () => {
    if (photos.length === 0 || analyzing) return
    setError(null)
    setAnalyzing(true)
    try {
      const res = await fetch('/api/catalog/assistant/analyze', {
        method: 'POST',
        // El servidor corta a los 80 s y devuelve los créditos; esto es por si se cae la conexión.
        signal: AbortSignal.timeout(100_000),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          photos: photos.map((p) => ({
            imageUrl: p.imageUrl,
            base64: p.base64,
            mimeType: p.mimeType,
          })),
          ownerNote: ownerNote.trim() || null,
        }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.ok) {
        setError(data?.error || 'No se pudieron analizar las fotos.')
        return
      }

      if (!Array.isArray(data.items) || data.items.length === 0) {
        setError('No se detectaron artículos claros en las fotos. Prueba con otra foto más nítida.')
        return
      }

      setItems(data.items)
      setMissingFields(data.missingFields ?? [])
      setChatHistory([{ role: 'assistant', text: data.firstQuestion }])
      setStep('review')
    } catch (err) {
      setError(
        err instanceof DOMException && err.name === 'TimeoutError'
          ? 'La IA tardó demasiado. Si se cobraron créditos y no recibiste nada, se devuelven solos. Intenta de nuevo con menos fotos.'
          : 'Se perdió la conexión mientras se analizaban las fotos. Revisa tu internet y vuelve a intentarlo.'
      )
    } finally {
      setAnalyzing(false)
    }
  }

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault()
    const text = chatDraft.trim()
    if (!text || chatSending) return

    const optimisticHistory: AssistantChatTurn[] = [
      ...chatHistory,
      { role: 'owner', text },
    ]
    setChatHistory(optimisticHistory)
    setChatDraft('')
    setError(null)
    setChatSending(true)

    try {
      const res = await fetch('/api/catalog/assistant/chat', {
        method: 'POST',
        signal: AbortSignal.timeout(60_000),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          items,
          commonInfo,
          history: chatHistory,
        }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.ok) {
        setChatHistory(chatHistory)
        setChatDraft(text)
        setError(data?.error || 'El asistente no pudo responder.')
        return
      }

      setItems(data.items)
      setCommonInfo(data.commonInfo ?? {})
      setMissingFields(data.missingFields ?? [])
      setChatHistory([
        ...optimisticHistory,
        { role: 'assistant', text: data.reply },
      ])
    } catch {
      setChatHistory(chatHistory)
      setChatDraft(text)
      setError('Error de conexión con el asistente.')
    } finally {
      setChatSending(false)
    }
  }

  const updateItem = (tempId: string, updater: (prev: AssistantItemDraft) => AssistantItemDraft) => {
    setItems((prev) => prev.map((item) => (item.tempId === tempId ? updater(item) : item)))
  }

  const selectedItems = items.filter((i) => i.selected)
  const unconfirmedCount = selectedItems.filter(
    (i) => !i.priceConfirmed || i.confirmedPrice === null
  ).length

  const handleSaveSelected = async () => {
    if (selectedItems.length === 0) {
      setError('Palomea al menos un artículo para guardarlo.')
      return
    }
    if (unconfirmedCount > 0) {
      setError(
        `Faltan ${unconfirmedCount} artículo${unconfirmedCount === 1 ? '' : 's'} por confirmar precio. Confirma cada precio antes de guardar.`
      )
      return
    }

    setError(null)
    setSaving(true)
    try {
      const payload = {
        items: selectedItems.map((item) => ({
          type: item.type,
          name: item.name,
          description: item.description || null,
          price: item.confirmedPrice!,
          priceConfirmed: true as const,
          imageUrls: item.imageUrls,
          details: {
            ...item.details,
            condition: item.details.condition || commonInfo.defaultCondition || null,
            stock: item.details.stock ?? commonInfo.defaultStock ?? null,
            delivery: item.details.delivery || commonInfo.delivery || null,
            paymentMethods: item.details.paymentMethods || commonInfo.paymentMethods || null,
          },
        })),
      }

      const res = await fetch('/api/catalog/assistant/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.ok) {
        setError(data?.error || 'No se pudieron guardar los artículos.')
        return
      }

      onSaved(data.offerings)
    } catch {
      setError('Error de conexión al guardar en tu catálogo.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-background/75 backdrop-blur-md sm:items-center sm:p-5">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Agregar con IA desde fotos"
        className="flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-[32px] border border-line bg-surface shadow-2xl [animation:bz-sheet_.45s_cubic-bezier(.34,1.35,.5,1)_both] sm:rounded-[32px]"
      >
        <div className="mx-auto mt-2.5 h-1.5 w-12 shrink-0 rounded-full bg-line sm:hidden" aria-hidden />

        {/* Encabezado */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className="bz-tint grid size-11 shrink-0 place-items-center rounded-[16px]"
              style={{ '--c': '#eba463' } as CSSProperties}
            >
              <Sparkles className="size-5" aria-hidden />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-xl font-extrabold text-foreground">
                Agregar con IA desde fotos
              </h2>
              <p className="text-xs text-muted">
                1 crédito por foto analizada y 1 por respuesta. Los precios sugeridos nunca se guardan sin tu confirmación.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar asistente"
            className="bz-press inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line bg-raised text-foreground"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>

        {/* Contenido con scroll */}
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
          {error && (
            <div
              className="bz-tint rounded-[18px] px-4 py-3 text-sm font-semibold"
              style={{ '--c': '#ff5fa2' } as CSSProperties}
            >
              {error}
            </div>
          )}

          {step === 'upload' ? (
            <div className="space-y-5">
              <section className="space-y-4 rounded-[24px] border border-line bg-raised p-4 sm:p-5">
                <p className="text-sm text-foreground">
                  Sube una o varias fotos de tus productos (por ejemplo, una foto con varios libros o artículos juntos). La IA detectará cada uno por separado.
                </p>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={uploadingPhoto || analyzing || photos.length >= MAX_PHOTOS}
                    onClick={() => galleryRef.current?.click()}
                    className="bz-press inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-bold text-foreground disabled:opacity-40"
                  >
                    <Upload className="size-4 text-accent" aria-hidden />
                    Elegir fotos ({photos.length}/{MAX_PHOTOS})
                  </button>
                  <button
                    type="button"
                    disabled={uploadingPhoto || analyzing || photos.length >= MAX_PHOTOS}
                    onClick={() => cameraRef.current?.click()}
                    className="bz-press inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-bold text-foreground disabled:opacity-40"
                  >
                    <Camera className="size-4 text-accent" aria-hidden />
                    Tomar foto
                  </button>
                </div>

                <input
                  ref={galleryRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files) void handleSelectPhotos(e.target.files)
                    e.target.value = ''
                  }}
                />
                <input
                  ref={cameraRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files) void handleSelectPhotos(e.target.files)
                    e.target.value = ''
                  }}
                />

                {uploadingPhoto && (
                  <p className="inline-flex items-center gap-2 text-xs font-semibold text-accent">
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                    Optimizando y subiendo fotos...
                  </p>
                )}

                {photos.length > 0 && (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {photos.map((photo, idx) => (
                      <div
                        key={photo.id}
                        className="overflow-hidden rounded-[20px] border border-line bg-surface"
                      >
                        <div className="aspect-square w-full bg-background">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={photo.imageUrl}
                            alt={`Foto ${idx + 1} para analizar`}
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <div className="flex items-center justify-between border-t border-line px-3 py-1.5">
                          <span className="text-xs font-semibold text-muted">Foto {idx + 1}</span>
                          <button
                            type="button"
                            onClick={() => setPhotos((prev) => prev.filter((p) => p.id !== photo.id))}
                            aria-label="Quitar foto"
                            className="bz-tint bz-press inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-full"
                            style={{ '--c': '#ff5fa2' } as CSSProperties}
                          >
                            <Trash2 className="size-4" aria-hidden />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <label className="block space-y-1.5">
                <span className="block text-sm font-bold text-foreground">
                  Contexto opcional para la IA
                </span>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={ownerNote}
                  onChange={(e) => setOwnerNote(e.target.value)}
                  placeholder="Cuéntale en una línea qué hay en las fotos (opcional)"
                  className="min-h-20 w-full rounded-[20px] border border-line bg-raised px-4 py-3 text-base text-foreground placeholder:text-muted focus:border-accent focus:outline-none sm:text-sm"
                />
                <span className="block text-xs text-muted">
                  Ej. Son libros usados en buen estado, vendo en Puebla y hago envíos por paquetería.
                </span>
              </label>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs font-medium text-muted">
                  {photos.length > 0
                    ? `Costo del análisis: ${photos.length} crédito${photos.length === 1 ? '' : 's'}.`
                    : 'Sube al menos una foto para comenzar.'}
                </p>
                <button
                  type="button"
                  disabled={photos.length === 0 || uploadingPhoto || analyzing}
                  onClick={() => void handleAnalyze()}
                  className="bz-press inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-foreground px-6 text-sm font-extrabold text-background disabled:opacity-40 sm:w-auto"
                >
                  {analyzing ? (
                    <>
                      <Loader2 className="size-4 animate-spin" aria-hidden />
                      {elapsed < 5 ? 'Analizando fotos…' : `Leyendo tus productos… ${elapsed} s`}
                    </>
                  ) : (
                    <>
                      <Sparkles className="size-4" aria-hidden />
                      Analizar fotos con IA
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Chat corto para completar lo que falta */}
              <section className="space-y-3 rounded-[24px] border border-line bg-raised p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-base font-extrabold text-foreground">
                    Completa los datos faltantes ({items.length} detectado{items.length === 1 ? '' : 's'})
                  </h3>
                  {missingFields.length > 0 ? (
                    <span
                      className="bz-tint rounded-full px-3 py-1 text-xs font-bold"
                      style={{ '--c': '#ffd36b' } as CSSProperties}
                    >
                      Falta: {missingFields.join(', ')}
                    </span>
                  ) : (
                    <span
                      className="bz-tint rounded-full px-3 py-1 text-xs font-bold"
                      style={{ '--c': '#5eead4' } as CSSProperties}
                    >
                      Datos completos
                    </span>
                  )}
                </div>

                <div className="max-h-56 space-y-2.5 overflow-y-auto rounded-[20px] border border-line bg-background/60 p-3">
                  {chatHistory.map((turn, idx) => (
                    <div
                      key={idx}
                      className={`flex ${turn.role === 'owner' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[88%] px-3.5 py-2.5 text-sm ${
                          turn.role === 'owner'
                            ? 'rounded-[20px] rounded-tr-[6px] border border-line bg-tile-teal text-tile-teal-ink'
                            : 'rounded-[20px] rounded-tl-[6px] border border-line bg-tile-violet text-tile-violet-ink'
                        }`}
                      >
                        <p className="whitespace-pre-wrap break-words">{turn.text}</p>
                      </div>
                    </div>
                  ))}
                </div>

                <form onSubmit={(e) => void handleSendChat(e)} className="flex flex-col gap-2 sm:flex-row">
                  <input
                    value={chatDraft}
                    onChange={(e) => setChatDraft(e.target.value)}
                    disabled={chatSending}
                    placeholder="Ej. Todos son usados en buen estado, 1 pieza de cada uno, entrego en centro y acepto efectivo o transferencia"
                    className="min-h-11 w-full flex-1 rounded-full border border-line bg-surface px-4 text-sm text-foreground placeholder:text-muted focus:border-accent focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={chatSending || !chatDraft.trim()}
                    className="bz-press inline-flex min-h-11 w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full bg-foreground px-5 text-xs font-extrabold text-background disabled:opacity-40 sm:w-auto"
                  >
                    <Send className="size-4" aria-hidden />
                    {chatSending ? 'Enviando...' : 'Responder'}
                  </button>
                </form>
              </section>

              {/* Lista de fichas propuestas */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-base font-extrabold text-foreground">
                    Elige qué artículos guardar y confirma su precio
                  </h3>
                  <span className="text-xs font-semibold text-muted">
                    {selectedItems.length} de {items.length} seleccionados
                  </span>
                </div>

                <div className="space-y-3">
                  {items.map((item) => (
                    <article
                      key={item.tempId}
                      className={`space-y-3 rounded-[24px] border p-4 transition-opacity ${
                        item.selected
                          ? 'border-line bg-raised'
                          : 'border-line/60 bg-raised/40 opacity-60'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-bold text-foreground">
                          <input
                            type="checkbox"
                            checked={item.selected}
                            onChange={(e) =>
                              updateItem(item.tempId, (prev) => ({
                                ...prev,
                                selected: e.target.checked,
                              }))
                            }
                            className="size-5 rounded border-line accent-accent"
                          />
                          <span>Guardar en catálogo</span>
                        </label>

                        {item.priceConfirmed && item.confirmedPrice !== null ? (
                          <span
                            className="bz-tint rounded-full px-3 py-1 text-xs font-bold"
                            style={{ '--c': '#5eead4' } as CSSProperties}
                          >
                            Precio confirmado
                          </span>
                        ) : (
                          <span
                            className="bz-tint rounded-full px-3 py-1 text-xs font-bold"
                            style={{ '--c': '#ffd36b' } as CSSProperties}
                          >
                            Falta confirmar precio
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[96px_minmax(0,1fr)]">
                        {item.imageUrls[0] && (
                          <div className="size-24 overflow-hidden rounded-[18px] border border-line bg-surface">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={item.imageUrls[0]}
                              alt={item.name}
                              className="h-full w-full object-cover"
                            />
                          </div>
                        )}

                        <div className="min-w-0 space-y-3">
                          <label className="block space-y-1">
                            <span className="block text-xs font-bold text-muted">Nombre del artículo</span>
                            <input
                              value={item.name}
                              onChange={(e) =>
                                updateItem(item.tempId, (prev) => ({
                                  ...prev,
                                  name: e.target.value,
                                }))
                              }
                              className={INPUT_CLASS}
                            />
                          </label>

                          <label className="block space-y-1">
                            <span className="block text-xs font-bold text-muted">Descripción vendedora</span>
                            <textarea
                              rows={2}
                              value={item.description}
                              onChange={(e) =>
                                updateItem(item.tempId, (prev) => ({
                                  ...prev,
                                  description: e.target.value,
                                }))
                              }
                              className={`${INPUT_CLASS} min-h-16`}
                            />
                          </label>

                          {/* Precio sugerido vs precio confirmado */}
                          <div className="space-y-2.5 rounded-[20px] border border-line bg-surface p-3.5">
                            {item.suggestedPrice !== null && (
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs text-muted">
                                  Precio sugerido (orientativo):{' '}
                                  <strong className="font-display text-sm font-extrabold text-accent">
                                    {item.suggestedPrice} {currency}
                                  </strong>
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateItem(item.tempId, (prev) => ({
                                      ...prev,
                                      confirmedPrice: prev.suggestedPrice,
                                      priceConfirmed: true,
                                    }))
                                  }
                                  className="bz-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-line bg-raised px-4 text-xs font-bold text-foreground"
                                >
                                  <Check className="size-4 text-accent" aria-hidden />
                                  Aceptar sugerido
                                </button>
                              </div>
                            )}

                            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                              <label className="block space-y-1">
                                <span className="block text-xs font-bold text-muted">
                                  Precio final confirmado ({currency})
                                </span>
                                <input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  value={item.confirmedPrice ?? ''}
                                  placeholder="Escribe el precio real"
                                  onChange={(e) => {
                                    const rawVal = e.target.value
                                    const num = rawVal === '' ? null : Number(rawVal)
                                    updateItem(item.tempId, (prev) => ({
                                      ...prev,
                                      confirmedPrice:
                                        num !== null && Number.isFinite(num) && num >= 0 ? num : null,
                                      priceConfirmed:
                                        num !== null && Number.isFinite(num) && num >= 0,
                                    }))
                                  }}
                                  className={INPUT_CLASS}
                                />
                              </label>

                              <div className="grid grid-cols-2 gap-2">
                                <label className="block space-y-1">
                                  <span className="block text-xs font-bold text-muted">Estado</span>
                                  <input
                                    value={item.details.condition ?? commonInfo.defaultCondition ?? ''}
                                    placeholder="Nuevo / Usado"
                                    onChange={(e) =>
                                      updateItem(item.tempId, (prev) => ({
                                        ...prev,
                                        details: {
                                          ...prev.details,
                                          condition: e.target.value || null,
                                        },
                                      }))
                                    }
                                    className={INPUT_CLASS}
                                  />
                                </label>
                                <label className="block space-y-1">
                                  <span className="block text-xs font-bold text-muted">Existencias</span>
                                  <input
                                    value={
                                      item.details.stock !== undefined && item.details.stock !== null
                                        ? String(item.details.stock)
                                        : commonInfo.defaultStock !== undefined &&
                                            commonInfo.defaultStock !== null
                                          ? String(commonInfo.defaultStock)
                                          : ''
                                    }
                                    placeholder="Ej. 1"
                                    onChange={(e) =>
                                      updateItem(item.tempId, (prev) => ({
                                        ...prev,
                                        details: {
                                          ...prev.details,
                                          stock: e.target.value.trim() || null,
                                        },
                                      }))
                                    }
                                    className={INPUT_CLASS}
                                  />
                                </label>
                              </div>
                            </div>
                          </div>

                          {(item.details.facts.length > 0 ||
                            item.details.audience ||
                            item.details.sellingPoints.length > 0) && (
                            <div className="space-y-1 text-xs text-muted">
                              {item.details.audience && (
                                <p>
                                  <span className="font-bold text-foreground">Para quién es: </span>
                                  {item.details.audience}
                                </p>
                              )}
                              {item.details.facts.length > 0 && (
                                <p>
                                  <span className="font-bold text-foreground">Datos: </span>
                                  {item.details.facts.join(' · ')}
                                </p>
                              )}
                              {item.details.sellingPoints.length > 0 && (
                                <p>
                                  <span className="font-bold text-foreground">Puntos fuertes: </span>
                                  {item.details.sellingPoints.join(' · ')}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Pie */}
        {step === 'review' && (
          <div className="shrink-0 space-y-2.5 border-t border-line bg-surface px-5 py-3.5 pb-[max(16px,env(safe-area-inset-bottom))] sm:px-6">
            {unconfirmedCount > 0 && selectedItems.length > 0 && (
              <p className="text-center text-xs font-semibold text-accent sm:text-right">
                Confirma el precio de {unconfirmedCount} artículo{unconfirmedCount === 1 ? '' : 's'} arriba para poder guardar.
              </p>
            )}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                disabled={saving}
                onClick={() => setStep('upload')}
                className="bz-press inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-full border border-line bg-raised px-5 text-sm font-bold text-foreground disabled:opacity-40 sm:w-auto"
              >
                Subir otras fotos
              </button>

              <button
                type="button"
                disabled={saving || selectedItems.length === 0 || unconfirmedCount > 0}
                onClick={() => void handleSaveSelected()}
                className="bz-press inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-foreground px-6 text-sm font-extrabold text-background disabled:opacity-40 sm:w-auto"
              >
                {saving ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                    Guardando...
                  </>
                ) : (
                  `Guardar ${selectedItems.length} en el catálogo`
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
