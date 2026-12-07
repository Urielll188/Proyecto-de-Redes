'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { CheckCircle2, Loader2, Send, Sparkles, X } from 'lucide-react'
import {
  INTERVIEW_TOPICS,
  type InterviewTurn,
} from '@/lib/profile/business-interview'
import type {
  BusinessFicha,
  BusinessStrategy,
} from '@/lib/profile/business-profile-schema'

interface BusinessInterviewModalProps {
  businessName: string
  initialFicha: BusinessFicha | null
  onClose: () => void
  onCompleted: (payload: {
    description: string | null
    tone: string | null
    serviceAreas: string[]
    ficha: BusinessFicha
    estrategia: BusinessStrategy | null
  }) => void
}

const EMPTY_FICHA: BusinessFicha = {
  whatWeSell: '',
  targetAudience: '',
  zone: '',
  delivery: '',
  paymentMethods: '',
  schedule: '',
  differentiator: '',
  policies: '',
}

export function BusinessInterviewModal({
  businessName,
  initialFicha,
  onClose,
  onCompleted,
}: BusinessInterviewModalProps) {
  const [ficha, setFicha] = useState<BusinessFicha>(initialFicha ?? EMPTY_FICHA)
  const [progress, setProgress] = useState(0)
  const [completed, setCompleted] = useState(false)
  const [history, setHistory] = useState<InterviewTurn[]>([
    {
      role: 'assistant',
      text: `Hola, vamos a completar la ficha de ${businessName} con unas 8 preguntas cortas para que la vendedora IA conozca bien tu negocio y te prepare una estrategia de ventas.\n\n${INTERVIEW_TOPICS[0].question}`,
    },
  ])
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const endRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [history.length, sending])

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault()
    const text = draft.trim()
    if (!text || sending || completed) return

    const optimistic: InterviewTurn[] = [...history, { role: 'owner', text }]
    setHistory(optimistic)
    setDraft('')
    setError(null)
    setSending(true)

    try {
      const res = await fetch('/api/business/interview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          history,
          draftFicha: ficha,
        }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.ok) {
        setHistory(history)
        setDraft(text)
        setError(data?.error || 'No se pudo procesar tu respuesta.')
        return
      }

      setFicha(data.ficha)
      setProgress(data.progress ?? 0)
      setHistory([...optimistic, { role: 'assistant', text: data.reply }])

      if (data.completed) {
        setCompleted(true)
        onCompleted({
          description: data.description ?? null,
          tone: data.tone ?? null,
          serviceAreas: Array.isArray(data.serviceAreas) ? data.serviceAreas : [],
          ficha: data.ficha,
          estrategia: data.estrategia ?? null,
        })
      }
    } catch {
      setHistory(history)
      setDraft(text)
      setError('Error de conexión. Intenta de nuevo.')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-background/75 backdrop-blur-md sm:items-center sm:p-5">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Completar ficha del negocio con IA"
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-[32px] border border-line bg-surface shadow-2xl [animation:bz-sheet_.45s_cubic-bezier(.34,1.35,.5,1)_both] sm:rounded-[32px]"
      >
        <div className="mx-auto mt-2.5 h-1.5 w-12 shrink-0 rounded-full bg-line sm:hidden" aria-hidden />

        {/* Encabezado */}
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-extrabold text-foreground">
                Completar ficha con IA
              </h2>
              <span
                className="bz-tint rounded-full px-3 py-0.5 text-xs font-bold"
                style={{ '--c': completed ? '#5eead4' : '#b9a4ff' } as CSSProperties}
              >
                {completed ? 'Completa' : `${progress} de ${INTERVIEW_TOPICS.length} temas`}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-muted">
              1 crédito por respuesta. Al terminar guarda tu descripción, tono, entregas, pagos, horario y Estrategia de ventas.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar entrevista"
            className="bz-press inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line bg-raised text-foreground"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>

        {/* Barra de temas */}
        <div className="flex flex-wrap gap-1.5 border-b border-line bg-raised/60 px-5 py-3">
          {INTERVIEW_TOPICS.map((topic) => {
            const done = Boolean(ficha[topic.key]?.trim())
            return (
              <span
                key={topic.key}
                className={
                  done
                    ? 'bz-tint rounded-full px-2.5 py-0.5 text-xs font-bold'
                    : 'rounded-full border border-line bg-surface px-2.5 py-0.5 text-xs font-semibold text-muted'
                }
                style={done ? ({ '--c': '#5eead4' } as CSSProperties) : undefined}
              >
                {topic.label}
              </span>
            )
          })}
        </div>

        {/* Historial */}
        <div className="flex-1 space-y-3 overflow-y-auto bg-background/60 p-4 sm:p-5">
          {history.map((turn, idx) => (
            <div
              key={idx}
              className={`flex ${turn.role === 'owner' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[88%] px-4 py-3 text-sm leading-relaxed ${
                  turn.role === 'owner'
                    ? 'rounded-[22px] rounded-tr-[6px] border border-line bg-tile-teal text-tile-teal-ink'
                    : 'rounded-[22px] rounded-tl-[6px] border border-line bg-tile-violet text-tile-violet-ink'
                }`}
              >
                <p className="whitespace-pre-wrap break-words">{turn.text}</p>
              </div>
            </div>
          ))}

          {sending && (
            <div className="flex justify-start">
              <div className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-4 py-2 text-xs font-semibold text-muted">
                <Loader2 className="size-4 animate-spin text-accent" aria-hidden />
                Analizando tu respuesta...
              </div>
            </div>
          )}

          {completed && (
            <div
              className="bz-tint rounded-[22px] p-4"
              style={{ '--c': '#5eead4' } as CSSProperties}
            >
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 size-5 shrink-0" aria-hidden />
                <div className="space-y-1">
                  <p className="font-display text-sm font-extrabold">
                    Ficha y Estrategia de ventas guardadas
                  </p>
                  <p className="text-xs opacity-90">
                    La vendedora IA ya usa tus entregas, formas de pago y horario, y tu Estrategia de ventas ya aparece en el inicio del panel.
                  </p>
                </div>
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Caja de respuesta */}
        <form
          onSubmit={(e) => void handleSend(e)}
          className="space-y-2.5 border-t border-line bg-surface p-4 pb-[max(16px,env(safe-area-inset-bottom))] sm:px-5"
        >
          {error && (
            <div
              className="bz-tint rounded-[16px] px-3.5 py-2 text-xs font-semibold"
              style={{ '--c': '#ff5fa2' } as CSSProperties}
            >
              {error}
            </div>
          )}

          {completed ? (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="bz-press inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-foreground px-6 text-sm font-extrabold text-background sm:w-auto"
              >
                <Sparkles className="size-4" aria-hidden />
                Ver mi ficha y estrategia
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <textarea
                  rows={2}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault()
                      if (draft.trim() && !sending) {
                        void handleSend(e)
                      }
                    }
                  }}
                  disabled={sending}
                  placeholder="Responde con tus palabras, sin preocuparte por el formato..."
                  className="min-h-[54px] w-full flex-1 resize-none rounded-[20px] border border-line bg-raised px-4 py-3 text-base text-foreground placeholder:text-muted focus:border-accent focus:outline-none disabled:opacity-50 sm:text-sm"
                  aria-label="Respuesta de la entrevista"
                />
                <button
                  type="submit"
                  disabled={sending || !draft.trim()}
                  className="bz-press inline-flex min-h-12 w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full bg-foreground px-5 text-sm font-extrabold text-background disabled:opacity-40 sm:w-auto"
                >
                  <Send className="size-4" aria-hidden />
                  {sending ? 'Enviando...' : 'Enviar'}
                </button>
              </div>
              <p className="text-xs text-muted">
                Puedes responder varias preguntas en un solo mensaje si prefieres ir más rápido.
              </p>
            </>
          )}
        </form>
      </div>
    </div>
  )
}
