'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { CheckCircle2, Flag, Loader2, Send, Sparkles, X } from 'lucide-react'
import {
  FIRST_QUESTION,
  INTERVIEW_TOPICS,
  type BusinessFicha,
  type BusinessStrategy,
  type InterviewTurn,
  type SavedInterview,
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
  extras: [],
}

/** El botón Terminar aparece después de unas cuantas respuestas, o cuando la IA ya no tiene dudas. */
const ANSWERS_BEFORE_FINISH = 4

export function BusinessInterviewModal({
  businessName,
  initialFicha,
  onClose,
  onCompleted,
}: BusinessInterviewModalProps) {
  const [ficha, setFicha] = useState<BusinessFicha>(initialFicha ?? EMPTY_FICHA)
  const [history, setHistory] = useState<InterviewTurn[]>([])
  const [pending, setPending] = useState<string[]>([])
  const [ready, setReady] = useState(false)
  const [completed, setCompleted] = useState(false)
  const [loading, setLoading] = useState(true)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState<'answer' | 'finish' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const endRef = useRef<HTMLDivElement | null>(null)

  const answers = history.filter((t) => t.role === 'owner').length
  const canFinish = !completed && (ready || answers >= ANSWERS_BEFORE_FINISH)

  // Retoma la charla guardada; si ya había terminado, sigue para agregar datos nuevos.
  useEffect(() => {
    let active = true
    const greeting = (text: string): InterviewTurn[] => [{ role: 'assistant', text }]
    fetch('/api/business/interview')
      .then((r) => r.json())
      .catch(() => null)
      .then((data: { ok?: boolean; ficha?: BusinessFicha | null; interview?: SavedInterview | null } | null) => {
        if (!active) return
        if (data?.ficha) setFicha(data.ficha)
        const saved = data?.interview
        if (saved && !saved.finished && saved.history.length > 0) {
          setHistory(saved.history)
          setPending(saved.pending)
          setReady(saved.ready)
        } else if (saved?.finished) {
          setHistory(
            greeting(
              `Ya tengo la ficha de ${businessName}. ¿Qué cambió o qué más quieres que sepa la vendedora? Por ejemplo: precios nuevos, otra forma de entrega o preguntas que te hacen seguido.`
            )
          )
        } else {
          setHistory(
            greeting(
              `Hola. Te voy a hacer las preguntas necesarias para que la vendedora IA conozca ${businessName} a fondo y no se equivoque con tus clientes. No son un número fijo: pregunto hasta que no me queden dudas. Tus respuestas se guardan solas, así que puedes salir y seguir después.\n\n${FIRST_QUESTION}`
            )
          )
        }
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [businessName])

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [history.length, sending])

  const send = async (mode: 'answer' | 'finish') => {
    const text = draft.trim()
    if (sending || completed) return
    if (mode === 'answer' && !text) return

    const before = history
    if (mode === 'answer') {
      setHistory([...history, { role: 'owner', text }])
      setDraft('')
    }
    setError(null)
    setSending(mode)

    try {
      const res = await fetch('/api/business/interview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, message: text, history: before, draftFicha: ficha }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.ok) {
        setHistory(before)
        if (mode === 'answer') setDraft(text)
        setError(data?.error || 'No se pudo procesar tu respuesta. Intenta de nuevo.')
        return
      }

      setFicha(data.ficha)
      setPending(Array.isArray(data.pending) ? data.pending : [])
      setReady(Boolean(data.ready))
      setHistory((h) => [...h, { role: 'assistant', text: data.reply }])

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
      setHistory(before)
      if (mode === 'answer') setDraft(text)
      setError('Sin conexión. Revisa tu internet e intenta de nuevo.')
    } finally {
      setSending(null)
    }
  }

  // Se dibuja directo en <body>: fuera de cualquier formulario y de contenedores animados que lo encogerían.
  if (typeof document === 'undefined') return null
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-background/75 backdrop-blur-md sm:items-center sm:p-5">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Entrevista del negocio con IA"
        className="flex h-[94dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-[32px] border border-line bg-surface shadow-2xl [animation:bz-sheet_.45s_cubic-bezier(.34,1.35,.5,1)_both] sm:h-[88dvh] sm:rounded-[32px]"
      >
        <div className="mx-auto mt-2.5 h-1.5 w-12 shrink-0 rounded-full bg-line sm:hidden" aria-hidden />

        {/* Encabezado */}
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <h2 className="font-display text-xl font-extrabold text-foreground">Entrevista del negocio</h2>
            <p className="mt-1 text-sm text-muted">
              {completed
                ? 'Ficha y estrategia guardadas.'
                : ready
                  ? 'Ya no me quedan dudas importantes.'
                  : pending.length > 0
                    ? `${answers} respuestas · me quedan ${pending.length} dudas`
                    : `${answers} respuestas guardadas`}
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

        {/* Temas cubiertos */}
        <div className="flex gap-1.5 overflow-x-auto border-b border-line bg-raised/60 px-5 py-3 [scrollbar-width:none]">
          {INTERVIEW_TOPICS.map((topic) => {
            const done = Boolean(ficha[topic.key]?.trim())
            return (
              <span
                key={topic.key}
                className={
                  done
                    ? 'bz-tint shrink-0 rounded-full px-3 py-1 text-xs font-bold'
                    : 'shrink-0 rounded-full border border-line bg-surface px-3 py-1 text-xs font-semibold text-muted'
                }
                style={done ? ({ '--c': '#5eead4' } as CSSProperties) : undefined}
              >
                {done ? '✓ ' : ''}
                {topic.label}
              </span>
            )
          })}
          {ficha.extras.length > 0 && (
            <span
              className="bz-tint shrink-0 rounded-full px-3 py-1 text-xs font-bold"
              style={{ '--c': '#b9a4ff' } as CSSProperties}
            >
              +{ficha.extras.length} datos extra
            </span>
          )}
        </div>

        {/* Conversación */}
        <div className="flex-1 space-y-3 overflow-y-auto bg-background/60 p-4 sm:p-5">
          {loading && (
            <div className="flex items-center gap-2 text-sm text-muted">
              <Loader2 className="size-4 animate-spin text-accent" aria-hidden /> Cargando tu entrevista…
            </div>
          )}
          {history.map((turn, idx) => (
            <div key={idx} className={`flex ${turn.role === 'owner' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[88%] px-4 py-3 text-[15px] leading-relaxed ${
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
              <div className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-4 py-2 text-sm font-semibold text-muted">
                <Loader2 className="size-4 animate-spin text-accent" aria-hidden />
                {sending === 'finish' ? 'Creando tu estrategia de ventas… (hasta 1 minuto)' : 'Leyendo tu respuesta…'}
              </div>
            </div>
          )}

          {!completed && pending.length > 0 && !sending && (
            <details className="rounded-[18px] border border-line bg-surface px-4 py-3 text-sm text-muted">
              <summary className="cursor-pointer font-semibold text-foreground">Lo que todavía quiero saber</summary>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {pending.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </details>
          )}

          {completed && (
            <div className="bz-tint rounded-[22px] p-4" style={{ '--c': '#5eead4' } as CSSProperties}>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 size-5 shrink-0" aria-hidden />
                <div className="space-y-1">
                  <p className="font-display text-base font-extrabold">Ficha y estrategia guardadas</p>
                  <p className="text-sm opacity-90">
                    La vendedora IA ya usa todo lo que me contaste, y tu estrategia de ventas aparece en Configuración.
                  </p>
                </div>
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Respuesta */}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            e.stopPropagation()
            void send('answer')
          }}
          className="space-y-2.5 border-t border-line bg-surface p-4 pb-[max(16px,env(safe-area-inset-bottom))] sm:px-5"
        >
          {error && (
            <div className="bz-tint rounded-[16px] px-3.5 py-2 text-sm font-semibold" style={{ '--c': '#ff5fa2' } as CSSProperties}>
              {error}
            </div>
          )}

          {completed ? (
            <button
              type="button"
              onClick={onClose}
              className="bz-press inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-foreground px-6 text-base font-extrabold text-background"
            >
              <Sparkles className="size-4" aria-hidden />
              Ver mi ficha y estrategia
            </button>
          ) : (
            <>
              {canFinish && (
                <button
                  type="button"
                  disabled={Boolean(sending)}
                  onClick={() => void send('finish')}
                  className={`bz-press inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full px-6 text-base font-extrabold disabled:opacity-50 ${
                    ready ? 'bg-foreground text-background' : 'border border-line bg-raised text-foreground'
                  }`}
                >
                  <Flag className="size-4" aria-hidden />
                  Terminar y crear mi estrategia · 1 crédito
                </button>
              )}
              <div className="flex items-end gap-2">
                <textarea
                  rows={2}
                  value={draft}
                  disabled={loading}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(min-width: 640px)').matches) {
                      e.preventDefault()
                      void send('answer')
                    }
                  }}
                  placeholder={ready ? 'Si quieres, agrega algo más…' : 'Escribe tu respuesta…'}
                  aria-label="Tu respuesta"
                  className="min-h-[52px] flex-1 resize-none rounded-[20px] border border-line bg-background px-4 py-3 text-base text-foreground placeholder:text-muted focus:border-accent focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!draft.trim() || Boolean(sending) || loading}
                  aria-label="Enviar respuesta"
                  className="bz-press inline-flex size-[52px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-accent text-background disabled:opacity-40"
                >
                  {sending === 'answer' ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <Send className="size-5" aria-hidden />}
                </button>
              </div>
              <p className="text-center text-xs text-muted">
                Preguntar es gratis. Solo al terminar se cobra 1 crédito por crear tu estrategia.
              </p>
            </>
          )}
        </form>
      </div>
    </div>,
    document.body
  )
}
