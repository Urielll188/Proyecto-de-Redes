'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import {
  CheckCircle2,
  Coins,
  Hand,
  Package,
  RotateCcw,
  Send,
  Sparkles,
} from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  Field,
  Input,
  PageHeader,
  Textarea,
  buttonClass,
} from '@/components/ui'
import type { ChatTurn, SalesReply } from '@/lib/ai/sales-agent'

interface SalesLabClientProps {
  businessName: string
  nicheName: string
  offeringPluralLabel: string
  offeringsCount: number
  initialCredits: number
  starterExamples: string[]
}

interface PracticeMessage {
  id: string
  from: 'cliente' | 'negocio'
  text: string
  handoff?: boolean
  readyToClose?: boolean
  summary?: string
  emptyReplyFallback?: boolean
}

const FALLBACK_HANDOFF_TEXT = 'Te comunico con una persona del equipo, en breve te responde.'

export function SalesLabClient({
  businessName,
  nicheName,
  offeringPluralLabel,
  offeringsCount,
  initialCredits,
  starterExamples,
}: SalesLabClientProps) {
  const [messages, setMessages] = useState<PracticeMessage[]>([])
  const [draft, setDraft] = useState('')
  const [customerName, setCustomerName] = useState('')
  const [creditsBalance, setCreditsBalance] = useState(initialCredits)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const bottomRef = useRef<HTMLDivElement | null>(null)
  const idCounterRef = useRef(0)

  const nextId = () => {
    idCounterRef.current += 1
    return `lab-${idCounterRef.current}`
  }

  useEffect(() => {
    if (messages.length === 0 && !sending) return
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages.length, sending])

  const sendPracticeMessage = async (rawText: string) => {
    const text = rawText.trim()
    if (!text || sending) return

    if (creditsBalance <= 0) {
      setError(
        'Tu negocio no tiene créditos disponibles. Activa un plan o compra una recarga para probar la vendedora.'
      )
      return
    }

    const historyForApi: ChatTurn[] = messages.map((m) => ({
      from: m.from,
      text: m.text,
    }))

    const userTurn: PracticeMessage = {
      id: nextId(),
      from: 'cliente',
      text,
    }

    setMessages((prev) => [...prev, userTurn])
    setDraft('')
    setError(null)
    setSending(true)

    try {
      const res = await fetch('/api/sales-lab/reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          history: historyForApi,
          customerName: customerName.trim() || null,
        }),
      })

      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.ok) {
        setMessages((prev) => prev.filter((m) => m.id !== userTurn.id))
        setDraft(text)
        setError(data?.error || 'No se pudo obtener respuesta de la vendedora.')
        return
      }

      const reply: SalesReply = data.reply
      if (typeof data.creditsBalance === 'number') {
        setCreditsBalance(data.creditsBalance)
      }

      const hasReplyText = Boolean(reply.reply && reply.reply.trim())
      const aiTurn: PracticeMessage = {
        id: nextId(),
        from: 'negocio',
        text: hasReplyText ? reply.reply : FALLBACK_HANDOFF_TEXT,
        handoff: reply.handoff,
        readyToClose: reply.readyToClose,
        summary: reply.summary,
        emptyReplyFallback: !hasReplyText,
      }

      setMessages((prev) => [...prev, aiTurn])
    } catch {
      setMessages((prev) => prev.filter((m) => m.id !== userTurn.id))
      setDraft(text)
      setError('Error de conexión al probar la vendedora. Intenta de nuevo.')
    } finally {
      setSending(false)
    }
  }

  const handleReset = () => {
    setMessages([])
    setDraft('')
    setError(null)
  }

  const outOfCredits = creditsBalance <= 0

  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-8">
      <PageHeader
        title="Probador de la vendedora"
        description={`Escribe como si fueras un cliente de ${businessName} y comprueba cómo respondería en WhatsApp con tu catálogo real.`}
      >
        <Button
          variant="secondary"
          onClick={handleReset}
          disabled={sending || (messages.length === 0 && !draft && !error)}
        >
          <RotateCcw className="h-4 w-4" />
          Empezar de nuevo
        </Button>
      </PageHeader>

      {/* Resumen de contexto */}
      <Card className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2 text-sm text-zinc-300">
            <Badge tone="neutral">{nicheName}</Badge>
            <span className="inline-flex items-center gap-1.5 text-xs text-zinc-300">
              <Package className="h-3.5 w-3.5 text-zinc-400" />
              {offeringsCount === 0
                ? 'Sin catálogo cargado'
                : `${offeringsCount} en tu catálogo`}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={outOfCredits ? 'danger' : 'accent'}>
              <span className="inline-flex items-center gap-1.5">
                <Coins className="h-3.5 w-3.5" />
                {creditsBalance} {creditsBalance === 1 ? 'crédito' : 'créditos'}
              </span>
            </Badge>
            <span className="text-xs text-zinc-400">1 crédito por respuesta</span>
          </div>
        </div>

        <p className="mt-3 text-xs text-zinc-400">
          Esta charla de práctica vive solo en tu pantalla: no crea contactos ni guarda mensajes en tu cuenta.
        </p>

        {offeringsCount === 0 && (
          <div className="mt-3 flex flex-col gap-2 rounded-lg border border-yellow-900/70 bg-yellow-950/30 p-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-yellow-100">
              Todavía no tienes {offeringPluralLabel} activos en tu catálogo. La vendedora no dará precios hasta que los agregues.
            </p>
            <Link href="/dashboard/catalogo" className={buttonClass('secondary', 'shrink-0 text-xs')}>
              Cargar catálogo
            </Link>
          </div>
        )}

        {outOfCredits && (
          <div className="mt-3 flex flex-col gap-2 rounded-lg border border-red-900/70 bg-red-950/40 p-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-red-200">
              Tu negocio no tiene créditos disponibles para probar respuestas.
            </p>
            <Link href="/dashboard/billing" className={buttonClass('primary', 'shrink-0 text-xs')}>
              Recargar créditos
            </Link>
          </div>
        )}
      </Card>

      {/* Nombre opcional del cliente de prueba */}
      <Card className="p-4">
        <Field
          label="Nombre del cliente de prueba (opcional)"
          hint="Si lo llenas, la vendedora usará este nombre igual que cuando un cliente escribe por WhatsApp."
        >
          <Input
            type="text"
            maxLength={80}
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder="Ej. María López"
          />
        </Field>
      </Card>

      {/* Ventana de chat */}
      <Card className="overflow-hidden p-0">
        <div className="flex items-center justify-between gap-2 border-b border-line bg-raised px-4 py-3">
          <div className="min-w-0">
            <p className="font-display truncate text-base font-semibold text-white">
              {businessName}
            </p>
            <p className="text-xs text-zinc-400">Simulador exacto de WhatsApp</p>
          </div>
          <Badge tone="accent">
            <span className="inline-flex items-center gap-1">
              <Sparkles className="h-3 w-3" />
              Modo práctica
            </span>
          </Badge>
        </div>

        {/* Historial */}
        <div className="min-h-[320px] max-h-[55vh] space-y-4 overflow-y-auto bg-zinc-950/60 p-4">
          {messages.length === 0 ? (
            <div className="space-y-4 py-4">
              <div className="text-center">
                <p className="font-display text-base font-semibold text-white">
                  Prueba cómo atiende tu vendedora
                </p>
                <p className="mx-auto mt-1 max-w-md text-sm text-zinc-400">
                  Toca uno de estos ejemplos o escribe abajo como si fueras un cliente real.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {starterExamples.map((example) => (
                  <button
                    key={example}
                    type="button"
                    disabled={sending || outOfCredits}
                    onClick={() => void sendPracticeMessage(example)}
                    className="min-h-11 w-full cursor-pointer rounded-lg border border-line bg-surface px-3.5 py-2.5 text-left text-sm text-zinc-200 transition-colors hover:border-accent hover:bg-raised disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {example}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              const isCustomer = msg.from === 'cliente'
              return (
                <div key={msg.id} className="space-y-2">
                  <div className={`flex ${isCustomer ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[88%] rounded-xl border px-3.5 py-2.5 sm:max-w-[78%] ${
                        isCustomer
                          ? 'border-line bg-raised text-zinc-100'
                          : 'border-cyan-800/70 bg-cyan-950/60 text-zinc-100'
                      }`}
                    >
                      <div className="mb-1 flex items-center gap-2">
                        {isCustomer ? (
                          <span className="text-xs font-medium text-zinc-400">
                            Tú (como cliente)
                          </span>
                        ) : (
                          <Badge tone="accent">Vendedora IA</Badge>
                        )}
                      </div>
                      <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-zinc-100">
                        {msg.text}
                      </p>
                      {msg.emptyReplyFallback && (
                        <p className="mt-1.5 text-xs text-zinc-400">
                          En WhatsApp real, cuando la IA pasa el caso sin redactar respuesta, el sistema envía este aviso automático.
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Aviso de listo para cerrar */}
                  {!isCustomer && msg.readyToClose && (
                    <div className="rounded-xl border border-emerald-800/80 bg-emerald-950/40 p-3.5">
                      <div className="flex items-start gap-2.5">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                        <div className="min-w-0 space-y-1">
                          <p className="text-sm font-semibold text-emerald-200">
                            Listo para cerrar
                          </p>
                          <p className="text-xs text-zinc-300">
                            En WhatsApp real, la IA pausaría el chat, cambiaría el contacto a etapa Negociando y dejaría este resumen para tu equipo:
                          </p>
                          {msg.summary && (
                            <p className="rounded-lg border border-emerald-900/80 bg-zinc-950/70 px-3 py-2 text-xs text-zinc-100 whitespace-pre-wrap break-words">
                              {msg.summary}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Aviso de traspaso a persona */}
                  {!isCustomer && msg.handoff && !msg.readyToClose && (
                    <div className="rounded-xl border border-yellow-800/80 bg-yellow-950/35 p-3.5">
                      <div className="flex items-start gap-2.5">
                        <Hand className="mt-0.5 h-4 w-4 shrink-0 text-yellow-200" />
                        <div className="min-w-0 space-y-1">
                          <p className="text-sm font-semibold text-yellow-100">
                            Pasaría a una persona
                          </p>
                          <p className="text-xs text-zinc-300">
                            En WhatsApp real, la IA pausaría las respuestas automáticas y avisaría a tu equipo con este resumen:
                          </p>
                          {msg.summary && (
                            <p className="rounded-lg border border-yellow-900/70 bg-zinc-950/70 px-3 py-2 text-xs text-zinc-100 whitespace-pre-wrap break-words">
                              {msg.summary}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )
            })
          )}

          {sending && (
            <div className="flex justify-start">
              <div className="rounded-xl border border-cyan-800/70 bg-cyan-950/40 px-3.5 py-2.5 text-sm text-zinc-300">
                La vendedora está escribiendo...
              </div>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Caja de envío */}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void sendPracticeMessage(draft)
          }}
          className="space-y-3 border-t border-line bg-surface p-4"
        >
          {error && (
            <div className="rounded-lg border border-red-900 bg-red-950/50 px-3 py-2 text-sm text-red-200">
              {error}
            </div>
          )}

          <Textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                if (draft.trim() && !sending && !outOfCredits) {
                  void sendPracticeMessage(draft)
                }
              }
            }}
            disabled={sending || outOfCredits}
            placeholder={
              outOfCredits
                ? 'Recarga créditos para seguir probando la vendedora...'
                : 'Escribe como si fueras un cliente...'
            }
            rows={2}
            className="min-h-20 resize-none"
            aria-label="Mensaje de prueba como cliente"
          />

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <Button
              type="button"
              variant="ghost"
              onClick={handleReset}
              disabled={sending || messages.length === 0}
              className="w-full sm:w-auto"
            >
              <RotateCcw className="h-4 w-4" />
              Empezar de nuevo
            </Button>

            <Button
              type="submit"
              variant="primary"
              disabled={sending || outOfCredits || !draft.trim()}
              className="w-full sm:w-auto"
            >
              <Send className="h-4 w-4" />
              {sending ? 'Respondiendo...' : 'Enviar mensaje'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  )
}
