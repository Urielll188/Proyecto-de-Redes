'use client'

import { useCallback, useEffect, useState } from 'react'

type Status = 'DESCONECTADO' | 'ESPERANDO_QR' | 'CONECTADO'
interface WhatsappView {
  status: Status
  phone: string | null
  qr: string | null
  pairingCode: string | null
}

const LABEL: Record<Status, string> = {
  DESCONECTADO: 'Sin conectar',
  ESPERANDO_QR: 'Esperando que escanees el QR',
  CONECTADO: 'Conectado',
}

export function WhatsappConnectClient({ businessName }: { businessName: string }) {
  const [wa, setWa] = useState<WhatsappView | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [phone, setPhone] = useState('')

  const call = useCallback(async (method: 'GET' | 'POST' | 'DELETE', body?: object) => {
    setError(null)
    const res = await fetch('/api/whatsapp/instance', {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data.ok) throw new Error(data.error || 'Error de conexión')
    setWa(data.whatsapp)
  }, [])

  const run = (method: 'POST' | 'DELETE', body?: object) => {
    setBusy(true)
    call(method, body)
      .catch((e: Error) => setError(e.message))
      .finally(() => setBusy(false))
  }

  // Carga el estado al abrir y lo sondea cada 4 s mientras se espera el escaneo.
  const waiting = wa?.status === 'ESPERANDO_QR'
  useEffect(() => {
    let cancelled = false
    const tick = () => call('GET').catch((e: Error) => !cancelled && setError(e.message))
    const first = setTimeout(tick, 0)
    const poll = waiting ? setInterval(tick, 4000) : undefined
    return () => {
      cancelled = true
      clearTimeout(first)
      if (poll) clearInterval(poll)
    }
  }, [waiting, call])

  return (
    <div className="mx-auto max-w-xl space-y-6 p-6 text-zinc-100">
      <header>
        <h1 className="text-2xl font-semibold">WhatsApp de {businessName}</h1>
        <p className="mt-1 text-sm text-zinc-400">
          Conecta el WhatsApp del negocio para que la vendedora IA atienda, se envíen los seguimientos y trabaje el cazador.
        </p>
      </header>

      <section className="rounded-2xl border border-white/10 bg-white/5 p-5">
        <div className="flex items-center justify-between">
          <span className="text-sm text-zinc-400">Estado</span>
          <span className={wa?.status === 'CONECTADO' ? 'font-medium text-emerald-400' : 'font-medium text-amber-300'}>
            {wa ? LABEL[wa.status] : 'Cargando…'}
            {wa?.status === 'CONECTADO' && wa.phone ? ` · +${wa.phone}` : ''}
          </span>
        </div>

        {wa?.status === 'ESPERANDO_QR' && wa.qr && (
          <div className="mt-5 flex flex-col items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={wa.qr} alt="Código QR para vincular WhatsApp" className="h-64 w-64 rounded-xl bg-white p-2" />
            <p className="text-center text-sm text-zinc-400">
              En tu teléfono: WhatsApp → Dispositivos vinculados → Vincular un dispositivo, y escanea el código.
            </p>
          </div>
        )}
        {wa?.pairingCode && (
          <p className="mt-4 text-center text-lg tracking-widest">
            Código de vinculación: <strong>{wa.pairingCode}</strong>
          </p>
        )}

        <div className="mt-5 flex flex-wrap gap-3">
          {wa?.status !== 'CONECTADO' ? (
            <button
              onClick={() => run('POST')}
              disabled={busy}
              className="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-medium text-black disabled:opacity-50"
            >
              {busy ? 'Generando…' : wa?.status === 'ESPERANDO_QR' ? 'Generar otro QR' : 'Conectar WhatsApp'}
            </button>
          ) : (
            <button
              onClick={() => confirm('¿Desconectar el WhatsApp? La vendedora y los seguimientos dejarán de funcionar.') && run('DELETE')}
              disabled={busy}
              className="rounded-xl border border-red-400/40 px-4 py-2 text-sm text-red-300 disabled:opacity-50"
            >
              Desconectar
            </button>
          )}
        </div>

        {wa?.status !== 'CONECTADO' && (
          <form
            className="mt-5 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              run('POST', { phoneNumber: phone })
            }}
          >
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="¿Sin cámara? Tu número: 52 1 55 1234 5678"
              className="flex-1 rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm"
            />
            <button disabled={busy || !phone} className="rounded-xl border border-white/20 px-3 py-2 text-sm disabled:opacity-50">
              Pedir código
            </button>
          </form>
        )}

        {error && <p className="mt-4 text-sm text-red-300">{error}</p>}
      </section>

      <p className="text-xs text-zinc-500">
        Usamos WhatsApp por vinculación QR. Envía mensajes con moderación: el envío masivo a desconocidos puede hacer que WhatsApp bloquee el número.
      </p>
    </div>
  )
}
