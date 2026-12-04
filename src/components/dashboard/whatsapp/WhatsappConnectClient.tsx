'use client'

import { useCallback, useEffect, useState } from 'react'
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

  // Estado inicial y sondeo cada 4 s mientras se espera el escaneo.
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

  const statusBadgeClass =
    wa?.status === 'CONECTADO'
      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
      : wa?.status === 'ESPERANDO_QR'
        ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
        : 'bg-zinc-800/80 text-zinc-300 border-white/10'

  return (
    <div className="mx-auto max-w-2xl space-y-6 pb-10 text-zinc-100">
      <header className="space-y-1.5">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-400">
          Canal WhatsApp · Evolution API
        </p>
        <h1 className="text-2xl sm:text-3xl font-bold text-white">
          WhatsApp de {businessName}
        </h1>
        <p className="text-sm text-zinc-400">
          Vincula el número de tu negocio para activar la Vendedora IA, el seguimiento automático y el Cazador.
        </p>
      </header>

      <section className="rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur-xl p-6 space-y-6">
        {/* Barra de estado */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl border flex items-center justify-center ${
                wa?.status === 'CONECTADO'
                  ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                  : 'bg-white/5 border-white/10 text-zinc-400'
              }`}
            >
              {wa?.status === 'CONECTADO' ? (
                <CheckCircle2 className="w-5 h-5" />
              ) : (
                <MessageSquare className="w-5 h-5" />
              )}
            </div>
            <div>
              <p className="text-xs uppercase tracking-wider text-zinc-500 font-semibold">
                Estado de la sesión
              </p>
              <p className="text-sm font-semibold text-white">
                {wa?.status === 'CONECTADO' && wa.phone ? `+${wa.phone}` : 'Una sesión dedicada por negocio'}
              </p>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold border self-start sm:self-center ${statusBadgeClass}`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                wa?.status === 'CONECTADO'
                  ? 'bg-emerald-400'
                  : wa?.status === 'ESPERANDO_QR'
                    ? 'bg-amber-400 animate-pulse'
                    : 'bg-zinc-500'
              }`}
            />
            {wa ? LABEL[wa.status] : 'Consultando estado…'}
          </span>
        </div>

        {/* Código QR */}
        {wa?.status === 'ESPERANDO_QR' && wa.qr && (
          <div className="rounded-2xl border border-white/10 bg-black/40 p-6 flex flex-col items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={wa.qr}
              alt="Código QR para vincular WhatsApp"
              className="h-64 w-64 rounded-2xl bg-white p-3 shadow-2xl"
            />
            <div className="text-center space-y-1 max-w-md">
              <p className="text-sm font-medium text-white">Escanea desde tu teléfono</p>
              <p className="text-xs text-zinc-400">
                Abre WhatsApp → Dispositivos vinculados → Vincular un dispositivo y apunta la cámara. Esta pantalla se actualiza sola cada 4 segundos.
              </p>
            </div>
          </div>
        )}

        {/* Pairing code */}
        {wa?.pairingCode && (
          <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 p-4 text-center space-y-1">
            <p className="text-xs text-cyan-300 font-medium">Código de vinculación de 8 dígitos</p>
            <p className="text-2xl font-black tracking-[0.25em] text-white font-mono">
              {wa.pairingCode}
            </p>
          </div>
        )}

        {/* Botones de acción */}
        <div className="flex flex-wrap items-center gap-3">
          {wa?.status !== 'CONECTADO' ? (
            <button
              type="button"
              onClick={() => run('POST')}
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 px-5 py-2.5 text-sm font-bold text-black shadow-lg shadow-emerald-500/20 transition-all cursor-pointer disabled:opacity-50"
            >
              {busy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : wa?.status === 'ESPERANDO_QR' ? (
                <RefreshCw className="w-4 h-4" />
              ) : (
                <QrCode className="w-4 h-4" />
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
              className="inline-flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 hover:bg-red-500/20 px-4 py-2.5 text-sm font-semibold text-red-300 transition-colors cursor-pointer disabled:opacity-50"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <PowerOff className="w-4 h-4" />}
              Desconectar sesión
            </button>
          )}
        </div>

        {/* Alternativa sin cámara */}
        {wa?.status !== 'CONECTADO' && (
          <form
            className="pt-4 border-t border-white/10 space-y-2.5"
            onSubmit={(e) => {
              e.preventDefault()
              run('POST', { phoneNumber: phone })
            }}
          >
            <label className="text-xs font-semibold text-zinc-400 flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 text-zinc-500" />
              ¿Sin cámara? Vincula con código numérico
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Tu número con código de país: 52 1 55 1234 5678"
                className="flex-1 rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-cyan-400/60"
              />
              <button
                type="submit"
                disabled={busy || !phone.trim()}
                className="rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 px-4 py-2.5 text-xs font-semibold text-zinc-200 transition-colors cursor-pointer disabled:opacity-50 shrink-0"
              >
                Pedir código
              </button>
            </div>
          </form>
        )}

        {error && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
            {error}
          </div>
        )}
      </section>

      <div className="rounded-xl border border-amber-500/20 bg-amber-500/[0.06] p-4 flex items-start gap-3 text-xs text-amber-200/80">
        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          Usamos vinculación por QR. Envía mensajes con moderación y respeta siempre la palabra{' '}
          <strong className="text-amber-200">BAJA</strong>: el envío masivo a desconocidos puede hacer que WhatsApp restrinja el número.
        </p>
      </div>
    </div>
  )
}
