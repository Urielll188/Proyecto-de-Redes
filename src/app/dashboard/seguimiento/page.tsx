'use client'

import React, { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import {
  AlertTriangle,
  MessageCircle,
  Mic,
  RefreshCw,
  Sparkles,
} from 'lucide-react'
import { toast } from 'sonner'
import { fetchVpsGet, fetchVpsPost, SeguimientoVps } from '@/lib/vps/types'

export default function SeguimientoPage() {
  const [seguimientos, setSeguimientos] = useState<SeguimientoVps[]>([])
  const [loading, setLoading] = useState(true)
  const [vpsOffline, setVpsOffline] = useState(false)
  const [ttsLoadingIdx, setTtsLoadingIdx] = useState<number | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)

  const cargarDatos = useCallback(async () => {
    setLoading(true)
    const data = await fetchVpsGet('/api/datos_seguros')
    setVpsOffline(Boolean(data.vpsOffline || data.ok === false))
    if (Array.isArray(data.seguimientos)) {
      setSeguimientos(data.seguimientos)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    let active = true
    void fetchVpsGet('/api/datos_seguros').then((data) => {
      if (!active) return
      setVpsOffline(Boolean(data.vpsOffline || data.ok === false))
      if (Array.isArray(data.seguimientos)) {
        setSeguimientos(data.seguimientos)
      }
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [])

  const handleGenerarNotaVoz = async (texto: string, idx: number) => {
    setTtsLoadingIdx(idx)
    const res = await fetchVpsPost('/api/tts_voz_mujer', { texto })
    setTtsLoadingIdx(null)
    const audioUrl = res.audio_data_url as string | undefined
    if (!audioUrl) {
      toast.error(res.error || 'No se pudo generar la nota de voz en el VPS.')
      return
    }
    if (audioRef.current) {
      audioRef.current.pause()
    }
    const audio = new Audio(audioUrl)
    audioRef.current = audio
    audio.play().catch(() => {})
    toast.success('Nota de voz generada y reproduciendo.')
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-pink">
            <Sparkles className="size-4" aria-hidden />
            Recuperación y recompra
          </p>
          <h1 className="line-clamp-2 font-display text-[clamp(26px,8vw,38px)] font-extrabold leading-tight tracking-[-0.035em] text-foreground">
            Seguimiento
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Mensajes sugeridos a las 24 h, 72 h y 15 días para retomar prospectos tibios y reactivar clientes.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void cargarDatos()}
          disabled={loading}
          className="bz-glass bz-press inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full border border-line px-4 text-sm font-bold text-foreground disabled:opacity-50"
        >
          <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} aria-hidden />
          Actualizar seguimientos
        </button>
      </header>

      {vpsOffline && (
        <div
          className="bz-tint flex items-center gap-3 rounded-[22px] p-4 text-xs font-semibold sm:text-sm"
          style={{ '--c': '#ffd36b' } as CSSProperties}
        >
          <AlertTriangle className="size-4 shrink-0" aria-hidden />
          <span>Modo sin conexión VPS: configura VPS_API_URL para sincronizar la cola de seguimiento.</span>
        </div>
      )}

      {loading ? (
        <section className="rounded-[28px] border border-line bg-surface/90 px-6 py-12 text-center text-sm text-muted">
          Cargando seguimientos...
        </section>
      ) : seguimientos.length === 0 ? (
        <section className="bz-enter rounded-[28px] border border-dashed border-line bg-surface/90 px-6 py-12 text-center">
          <div
            className="bz-tint mx-auto mb-3 grid size-14 place-items-center rounded-[20px]"
            style={{ '--c': '#ff5fa2' } as CSSProperties}
          >
            <Sparkles className="size-7" aria-hidden />
          </div>
          <p className="font-display text-xl font-extrabold text-foreground">
            No hay seguimientos pendientes
          </p>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-muted">
            Cuando haya clientes sin respuesta reciente listos para seguimiento, aparecerán aquí.
          </p>
        </section>
      ) : (
        <div className="bz-stagger space-y-4">
          {seguimientos.map((s, idx) => {
            const isVip = (s.etapa_seguimiento || '').toUpperCase().includes('VIP_15_DIAS')
            const cleanDigits = (s.telefono || '').replace(/\D/g, '')
            return (
              <article
                key={`${s.telefono}-${idx}`}
                className="space-y-4 rounded-[28px] border border-line bg-surface/90 p-[18px] sm:p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-lg font-extrabold text-foreground">
                        {s.nombre_tortilleria || s.telefono}
                      </h2>
                      <span
                        className="bz-tint rounded-full px-3 py-0.5 text-xs font-bold"
                        style={{ '--c': isVip ? '#ff5fa2' : '#ffd36b' } as CSSProperties}
                      >
                        {s.etapa_seguimiento}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-muted">
                      <span className="font-mono text-foreground/85">{s.telefono}</span>
                      {s.municipio ? ` · ${s.municipio}` : ''}
                    </p>
                  </div>

                  {cleanDigits && (
                    <a
                      href={`https://wa.me/${cleanDigits}?text=${encodeURIComponent(
                        s.mensaje_ia_sugerido || ''
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="bz-press inline-flex min-h-12 shrink-0 items-center gap-2 rounded-full bg-foreground px-5 text-xs font-extrabold text-background"
                    >
                      <MessageCircle className="size-4" aria-hidden />
                      Enviar por WhatsApp
                    </a>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div className="rounded-[20px] border border-line bg-raised/70 p-4">
                    <p className="text-xs font-bold text-muted">Último mensaje del cliente</p>
                    <p className="mt-1.5 text-sm text-foreground">
                      {s.ultimo_mensaje_cliente || 'Sin respuesta reciente'}
                    </p>
                  </div>

                  <div className="space-y-3 rounded-[20px] border border-line bg-raised p-4">
                    <p className="text-xs font-bold text-muted">Mensaje sugerido por la IA</p>
                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                      {s.mensaje_ia_sugerido}
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleGenerarNotaVoz(s.mensaje_ia_sugerido, idx)}
                      disabled={ttsLoadingIdx === idx}
                      className="bz-tint bz-press inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-4 text-xs font-bold disabled:opacity-40"
                      style={{ '--c': '#ff5fa2' } as CSSProperties}
                    >
                      <Mic className="size-4" aria-hidden />
                      {ttsLoadingIdx === idx ? 'Generando nota...' : 'Generar nota de voz'}
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
