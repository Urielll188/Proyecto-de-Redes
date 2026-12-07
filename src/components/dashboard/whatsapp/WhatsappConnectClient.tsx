'use client'

import { useCallback, useEffect, useState, type CSSProperties } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  MessageSquare,
  PowerOff,
  QrCode,
  RefreshCw,
  Smartphone,
} from 'lucide-react'

type Status = 'DESCONECTADO' | 'ESPERANDO_QR' | 'CONECTADO'
interface WhatsappView {
  status: Status
  phone: string | null
  qr: string | null
  pairingCode: string | null
}

const LABEL: Record<Status, string> = {
  DESCONECTADO: 'Sin conectar',
  ESPERANDO_QR: 'Esperando escaneo de QR',
  CONECTADO: 'Conectado y activo',
}

export function WhatsappConnectClient({ businessName }: { businessName: string }) {
  const [wa, setWa] = useState<WhatsappView | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [phone, setPhone] = useState('')

  const call = useCallback(async (method: 'GET' | 'POST' | 'DELETE', body?: object) => {
    const res = await fetch('/api/whatsapp/instance', {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data.ok) throw new Error(data.error || 'Error de conexión')
    setError(null)
    setWa(data.whatsapp)
  }, [])

  const run = (method: 'POST' | 'DELETE', body?: object) => {
    setBusy(true)
    setError(null)
    call(method, body)
      .catch((e: Error) => setError(e.message))
      .finally(() => setBusy(false))
  }

  useEffect(() => {
    let active = true
    void fetch('/api/whatsapp/instance')
      .then(async (res) => {
        const data = await res.json().catch(() => ({}))
        if (!res.ok || !data.ok) throw new Error(data.error || 'Error de conexión')
        if (active) {
          setError(null)
          setWa(data.whatsapp)
        }
      })
      .catch((e: Error) => {
        if (active) setError(e.message)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (wa?.status !== 'ESPERANDO_QR') return
    const t = setInterval(() => call('GET').catch(() => undefined), 4000)
    return () => clearInterval(t)
  }, [wa?.status, call])

  const statusColor =
    wa?.status === 'CONECTADO'
      ? '#5eead4'
      : wa?.status === 'ESPERANDO_QR'
        ? '#ffd36b'
        : '#eba463'

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header className="space-y-1">
        <p className="text-sm text-muted">Canal WhatsApp</p>
        <h1 className="line-clamp-2 font-display text-[clamp(26px,8vw,38px)] font-extrabold leading-tight tracking-[-0.035em] text-foreground">
          WhatsApp de {businessName}
        </h1>
        <p className="text-sm text-muted">
          Vincula el número de tu negocio para activar la vendedora IA, el seguimiento automático y el Cazador.
        </p>
      </header>

      <section className="bz-enter space-y-6 rounded-[28px] border border-line bg-surface/90 p-[18px] sm:p-6">
        {/* Barra de estado */}
        <div className="flex flex-col justify-between gap-3 border-b border-line pb-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <span
              className="bz-tint grid size-12 shrink-0 place-items-center rounded-[18px]"
              style={{ '--c': statusColor } as CSSProperties}
            >
              {wa?.status === 'CONECTADO' ? (
                <CheckCircle2 className="size-6" aria-hidden />
              ) : (
                <MessageSquare className="size-6" aria-hidden />
              )}
            </span>
            <div>
              <p className="text-xs font-bold text-muted">Estado de la sesión</p>
              <p className="font-display text-base font-extrabold text-foreground">
                {wa?.status === 'CONECTADO' && wa.phone
                  ? `+${wa.phone}`
                  : 'Una sesión dedicada por negocio'}
              </p>
            </div>
          </div>

          <span
            className="bz-tint inline-flex items-center gap-2 self-start rounded-full px-3.5 py-1.5 text-xs font-bold sm:self-center"
            style={{ '--c': statusColor } as CSSProperties}
          >
            <span
              className={`size-2 rounded-full bg-current ${
                wa?.status === 'ESPERANDO_QR' ? '[animation:bz-beat_1.2s_ease-in-out_infinite]' : ''
              }`}
              aria-hidden
            />
            {wa ? LABEL[wa.status] : 'Consultando estado…'}
          </span>
        </div>

        {/* Código QR */}
        {wa?.status === 'ESPERANDO_QR' && wa.qr && (
          <div className="flex flex-col items-center gap-4 rounded-[24px] border border-line bg-raised p-6">
            <div className="rounded-[22px] p-3 shadow-lg" style={{ backgroundColor: '#ffffff' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={wa.qr}
                alt="Código QR para vincular WhatsApp"
                className="h-64 w-64 rounded-[14px]"
              />
            </div>
            <div className="max-w-md space-y-1 text-center">
              <p className="font-display text-base font-bold text-foreground">
                Escanea desde tu teléfono
              </p>
              <p className="text-xs leading-relaxed text-muted">
                Abre WhatsApp → Dispositivos vinculados → Vincular un dispositivo y apunta la cámara. Esta pantalla se actualiza sola cada 4 segundos.
              </p>
            </div>
          </div>
        )}

        {/* Pairing code */}
        {wa?.pairingCode && (
          <div className="space-y-1 rounded-[24px] border border-line bg-tile-violet p-5 text-center text-tile-violet-ink">
            <p className="text-xs font-bold opacity-80">Código de vinculación de 8 dígitos</p>
            <p className="font-mono text-3xl font-black tracking-[0.25em]">{wa.pairingCode}</p>
          </div>
        )}

        {/* Botones de acción */}
        <div className="flex flex-wrap items-center gap-3">
          {wa?.status !== 'CONECTADO' ? (
            <button
              type="button"
              onClick={() => run('POST')}
              disabled={busy}
              className="bz-press inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-foreground px-6 text-sm font-extrabold text-background disabled:opacity-40"
            >
              {busy ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : wa?.status === 'ESPERANDO_QR' ? (
                <RefreshCw className="size-4" aria-hidden />
              ) : (
                <QrCode className="size-4" aria-hidden />
              )}
              {busy
                ? 'Generando…'
                : wa?.status === 'ESPERANDO_QR'
                  ? 'Generar otro QR'
                  : 'Conectar WhatsApp con QR'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() =>
                confirm(
                  '¿Desconectar el WhatsApp? La vendedora IA y los seguimientos dejarán de funcionar.'
                ) && run('DELETE')
              }
              disabled={busy}
              className="bz-tint bz-press inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full px-5 text-sm font-bold disabled:opacity-40"
              style={{ '--c': '#ff5fa2' } as CSSProperties}
            >
              {busy ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : (
                <PowerOff className="size-4" aria-hidden />
              )}
              Desconectar sesión
            </button>
          )}
        </div>

        {/* Alternativa sin cámara */}
        {wa?.status !== 'CONECTADO' && (
          <form
            className="space-y-3 border-t border-line pt-5"
            onSubmit={(e) => {
              e.preventDefault()
              run('POST', { phoneNumber: phone })
            }}
          >
            <label className="flex items-center gap-1.5 text-xs font-bold text-muted">
              <Smartphone className="size-4 text-accent" aria-hidden />
              ¿Sin cámara? Vincula con código numérico
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Tu número con código de país: 52 1 55 1234 5678"
                className="min-h-12 flex-1 rounded-full border border-line bg-raised px-4 text-sm text-foreground placeholder:text-muted focus:border-accent focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy || !phone.trim()}
                className="bz-press inline-flex min-h-12 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line bg-raised px-5 text-xs font-bold text-foreground disabled:opacity-40"
              >
                Pedir código
              </button>
            </div>
          </form>
        )}

        {error && (
          <div
            className="bz-tint rounded-[18px] px-4 py-3 text-xs font-semibold"
            style={{ '--c': '#ff5fa2' } as CSSProperties}
          >
            {error}
          </div>
        )}
      </section>

      <div
        className="bz-tint flex items-start gap-3 rounded-[24px] p-4 text-xs"
        style={{ '--c': '#ffd36b' } as CSSProperties}
      >
        <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
        <p className="leading-relaxed">
          Usamos vinculación por QR. Envía mensajes con moderación y respeta siempre la palabra{' '}
          <strong>BAJA</strong>: el envío masivo a desconocidos puede hacer que WhatsApp restrinja el número.
        </p>
      </div>
    </div>
  )
}
