'use client'

import { useState, type CSSProperties } from 'react'
import { Check, Compass, Copy, LineChart, MessageSquare, Package, Target } from 'lucide-react'
import type { BusinessStrategy } from '@/lib/profile/business-profile-schema'

interface SalesStrategyCardProps {
  businessName: string
  strategy: BusinessStrategy
}

const MSG_COLORS = ['#eba463', '#b9a4ff', '#5eead4']

export function SalesStrategyCard({ businessName, strategy }: SalesStrategyCardProps) {
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null)

  const handleCopy = async (text: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedIdx(idx)
      window.setTimeout(() => setCopiedIdx((prev) => (prev === idx ? null : prev)), 2000)
    } catch {
      // Fallback silencioso si el navegador bloquea el portapapeles
    }
  }

  return (
    <section className="space-y-5 rounded-[28px] border border-line bg-surface/90 p-[18px] sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
        <div className="min-w-0">
          <h2 className="font-display text-2xl font-extrabold text-foreground">
            Estrategia de ventas para {businessName}
          </h2>
          <p className="mt-1 text-sm text-muted">
            Plan práctico generado con la información real de tu negocio.
          </p>
        </div>
        <span
          className="bz-tint rounded-full px-3.5 py-1 text-xs font-bold"
          style={{ '--c': '#5eead4' } as CSSProperties}
        >
          Lista para usar
        </span>
      </div>

      {/* Cliente ideal y dónde encontrarlo */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="space-y-2 rounded-[22px] border border-line bg-raised p-4">
          <div className="flex items-center gap-2 font-display text-sm font-extrabold text-foreground">
            <Target className="size-4 shrink-0 text-accent" aria-hidden />
            Cliente ideal
          </div>
          <p className="text-sm leading-relaxed text-muted">{strategy.idealCustomer}</p>
        </div>

        <div className="space-y-2 rounded-[22px] border border-line bg-raised p-4">
          <div className="flex items-center gap-2 font-display text-sm font-extrabold text-foreground">
            <Compass className="size-4 shrink-0 text-accent" aria-hidden />
            Dónde encontrarlo
          </div>
          <ul className="space-y-1.5 text-sm text-muted">
            {strategy.whereToFindThem.map((channel, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-accent" aria-hidden />
                <span className="text-foreground/90">{channel}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* 3 mensajes listos para publicar */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 font-display text-base font-extrabold text-foreground">
          <MessageSquare className="size-4 shrink-0 text-accent" aria-hidden />
          Mensajes listos para publicar
        </div>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          {strategy.readyMessages.map((item, idx) => (
            <div
              key={`${item.title}-${idx}`}
              className="flex flex-col justify-between gap-3 rounded-[22px] border border-line bg-raised p-4"
            >
              <div className="space-y-2">
                <span
                  className="bz-tint inline-flex rounded-full px-3 py-0.5 text-xs font-bold"
                  style={{ '--c': MSG_COLORS[idx % MSG_COLORS.length] } as CSSProperties}
                >
                  {item.channel}
                </span>
                <h3 className="font-display text-base font-bold text-foreground">{item.title}</h3>
                <p className="whitespace-pre-wrap break-words text-xs leading-relaxed text-muted">
                  {item.message}
                </p>
              </div>

              <button
                type="button"
                onClick={() => void handleCopy(item.message, idx)}
                className="bz-press inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-line bg-surface px-4 text-xs font-bold text-foreground"
              >
                {copiedIdx === idx ? (
                  <>
                    <Check className="size-4 text-accent" aria-hidden />
                    Copiado
                  </>
                ) : (
                  <>
                    <Copy className="size-4" aria-hidden />
                    Copiar mensaje
                  </>
                )}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Paquetes/precios y métricas */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="space-y-2 rounded-[22px] border border-line bg-raised p-4">
          <div className="flex items-center gap-2 font-display text-sm font-extrabold text-foreground">
            <Package className="size-4 shrink-0 text-accent" aria-hidden />
            Ideas de paquetes y precios
          </div>
          <ul className="space-y-1.5 text-sm text-foreground/90">
            {strategy.bundleAndPriceIdeas.map((idea, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-accent" aria-hidden />
                <span>{idea}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-2 rounded-[22px] border border-line bg-raised p-4">
          <div className="flex items-center gap-2 font-display text-sm font-extrabold text-foreground">
            <LineChart className="size-4 shrink-0 text-accent" aria-hidden />
            Qué medir cada semana
          </div>
          <ul className="space-y-1.5 text-sm text-foreground/90">
            {strategy.metricsToTrack.map((metric, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-accent" aria-hidden />
                <span>{metric}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}
