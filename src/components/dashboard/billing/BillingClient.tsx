'use client'

import React, { useEffect, useState, type CSSProperties } from 'react'
import { toast } from 'sonner'
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  CreditCard,
  ExternalLink,
  Loader2,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react'
import {
  CREDIT_PACKS,
  SUBSCRIPTION_PLANS,
  formatPlanLabel,
  type BillingPlanId,
  type CreditPackId,
} from '@/lib/billing/plans'

export interface SerializedTransaction {
  id: string
  amount: number
  balanceAfter: number
  type: string
  description: string
  createdAt: string
}

interface BillingClientProps {
  creditsBalance: number
  planType: string
  hasStripeCustomer: boolean
  subscriptionExpiresAt: string | null
  stripeConfigured: boolean
  checkoutStatus?: string
  transactions: SerializedTransaction[]
}

function cleanDescription(text: string): string {
  return text.replace(/\s*\[stripe:[^\]]+\]/g, '').trim()
}

export function BillingClient({
  creditsBalance,
  planType,
  hasStripeCustomer,
  subscriptionExpiresAt,
  stripeConfigured,
  checkoutStatus,
  transactions,
}: BillingClientProps) {
  const [loadingTarget, setLoadingTarget] = useState<string | null>(null)

  useEffect(() => {
    if (checkoutStatus === 'success') {
      toast.success(
        '¡Pago recibido! Tus créditos y plan se están acreditando en segundos.'
      )
    } else if (checkoutStatus === 'cancelled') {
      toast.info('Pago cancelado. No se realizó ningún cargo.')
    }
  }, [checkoutStatus])

  const startCheckout = async (
    payload:
      | { kind: 'subscription'; planId: Exclude<BillingPlanId, 'FREE_TIER'> }
      | { kind: 'credits'; packId: CreditPackId },
    targetKey: string
  ) => {
    setLoadingTarget(targetKey)
    try {
      const res = await fetch('/api/stripe/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok || !data.url) {
        toast.error(data.error || 'No se pudo iniciar el checkout con Stripe')
        return
      }
      window.location.assign(data.url)
    } catch {
      toast.error('Error de red al conectar con Stripe')
    } finally {
      setLoadingTarget(null)
    }
  }

  const openPortal = async () => {
    setLoadingTarget('portal')
    try {
      const res = await fetch('/api/stripe/portal', { method: 'POST' })
      const data = await res.json()
      if (!res.ok || !data.url) {
        toast.error(data.error || 'No se pudo abrir el portal de facturación')
        return
      }
      window.location.assign(data.url)
    } catch {
      toast.error('Error de red al abrir el portal de Stripe')
    } finally {
      setLoadingTarget(null)
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      {/* Encabezado */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm text-muted">Facturación y créditos</p>
          <h1 className="line-clamp-2 font-display text-[clamp(26px,8vw,38px)] font-extrabold leading-tight tracking-[-0.035em] text-foreground">
            Créditos y plan
          </h1>
          <p className="mt-1 text-sm text-muted">
            Elige una suscripción mensual o recarga créditos sin vencimiento cuando los necesites.
          </p>
        </div>
      </header>

      {/* Avisos de estado */}
      {checkoutStatus === 'success' && (
        <div
          className="bz-tint flex items-center gap-3 rounded-[24px] p-4 text-sm font-semibold"
          style={{ '--c': '#5eead4' } as CSSProperties}
        >
          <ShieldCheck className="size-5 shrink-0" aria-hidden />
          <span>
            <strong>¡Pago confirmado!</strong> Si tu saldo aún no refleja los nuevos créditos, recarga la página en unos segundos mientras llega la confirmación de Stripe.
          </span>
        </div>
      )}

      {!stripeConfigured && (
        <div
          className="bz-tint rounded-[24px] p-4 text-sm font-semibold"
          style={{ '--c': '#ffd36b' } as CSSProperties}
        >
          Los pagos con tarjeta aún no están disponibles. Para activar tu plan o recargar créditos, habla con el equipo de BLITZR.
        </div>
      )}

      {/* Resumen actual estilo v3 */}
      <div className="bz-stagger grid gap-4 md:grid-cols-3">
        <section className="flex min-h-[180px] flex-col justify-between rounded-[28px] border border-line bg-tile-teal p-5 text-tile-teal-ink">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold opacity-80">Saldo disponible</span>
            <Sparkles className="size-5" aria-hidden />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-display text-[52px] font-extrabold leading-none tracking-[-0.04em] tabular-nums">
              {creditsBalance}
            </span>
            <span className="text-sm font-bold opacity-80">créditos IA</span>
          </div>
          <p className="mt-3 text-xs opacity-80">
            Se usan en la vendedora IA, fotos del catálogo, estrategia y publicaciones.
          </p>
        </section>

        <section className="flex min-h-[180px] flex-col justify-between rounded-[28px] border border-line bg-tile-violet p-5 text-tile-violet-ink">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold opacity-80">Plan activo</span>
            <Zap className="size-5" aria-hidden />
          </div>
          <div className="mt-3">
            <span className="font-display text-3xl font-extrabold leading-tight">
              {formatPlanLabel(planType)}
            </span>
            {subscriptionExpiresAt && (
              <p className="mt-1.5 text-xs font-semibold opacity-80">
                Próxima renovación:{' '}
                {new Date(subscriptionExpiresAt).toLocaleDateString('es-MX', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                  timeZone: 'America/Mexico_City',
                })}
              </p>
            )}
          </div>
          <p className="mt-3 text-xs opacity-80">
            Cambia de plan o cancela cuando quieras sin plazos forzosos.
          </p>
        </section>

        <section className="flex min-h-[180px] flex-col justify-between rounded-[28px] border border-line bg-surface/90 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-muted">Facturas y tarjetas</span>
            <CreditCard className="size-5 text-accent" aria-hidden />
          </div>
          <p className="mt-3 text-sm text-muted">
            Administra tus métodos de pago, descarga recibos o modifica tu suscripción desde el portal seguro de Stripe.
          </p>
          <button
            type="button"
            onClick={() => void openPortal()}
            disabled={!hasStripeCustomer || loadingTarget !== null}
            className="bz-press mt-4 inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-line bg-raised px-4 text-xs font-bold text-foreground disabled:cursor-not-allowed disabled:opacity-45"
          >
            {loadingTarget === 'portal' ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <ExternalLink className="size-4" aria-hidden />
            )}
            {hasStripeCustomer ? 'Abrir portal de Stripe' : 'Disponible tras tu primer pago'}
          </button>
        </section>
      </div>

      {/* Planes Mensuales */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-2xl font-extrabold text-foreground">Planes mensuales</h2>
          <p className="text-sm text-muted">
            Créditos recurrentes y herramientas multi-negocio para crecer de forma constante.
          </p>
        </div>

        <div className="bz-stagger grid gap-5 lg:grid-cols-3">
          {SUBSCRIPTION_PLANS.map((plan) => {
            const isCurrent = planType === plan.id
            const isFree = plan.id === 'FREE_TIER'
            const isLoading = loadingTarget === plan.id

            const cardBody = (
              <div className="flex h-full flex-col justify-between rounded-[26px] bg-surface p-6">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-xl font-extrabold text-foreground">
                      {plan.name}
                    </h3>
                    {isCurrent ? (
                      <span
                        className="bz-tint rounded-full px-3 py-0.5 text-xs font-bold"
                        style={{ '--c': '#5eead4' } as CSSProperties}
                      >
                        Plan actual
                      </span>
                    ) : plan.badge ? (
                      <span
                        className="bz-tint rounded-full px-3 py-0.5 text-xs font-bold"
                        style={{ '--c': '#eba463' } as CSSProperties}
                      >
                        {plan.badge}
                      </span>
                    ) : null}
                  </div>

                  <p className="mt-2 text-xs text-muted">{plan.tagline}</p>

                  <div className="mt-5 flex items-baseline gap-1.5">
                    <span className="font-display text-[44px] font-extrabold leading-none tracking-[-0.04em] tabular-nums text-foreground">
                      ${plan.monthlyPriceMxn}
                    </span>
                    <span className="text-sm font-medium text-muted">MXN / mes</span>
                  </div>
                  <p className="mt-1.5 text-xs font-bold text-accent">
                    Incluye {plan.monthlyCredits} créditos al mes
                  </p>

                  <ul className="mt-5 space-y-2.5">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2.5 text-sm text-foreground/90">
                        <Check className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-6 border-t border-line pt-4">
                  {isFree ? (
                    <div className="flex min-h-12 w-full items-center justify-center rounded-full bg-raised text-xs font-bold text-muted">
                      {isCurrent ? 'Tu plan actual' : 'Incluido por defecto'}
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isCurrent || loadingTarget !== null}
                      onClick={() =>
                        void startCheckout(
                          { kind: 'subscription', planId: plan.id as 'PRO_MONTHLY' | 'AGENCY_SCALE' },
                          plan.id
                        )
                      }
                      className={`bz-press inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full px-5 text-sm font-extrabold disabled:cursor-not-allowed disabled:opacity-45 ${
                        plan.highlighted
                          ? 'bg-foreground text-background'
                          : 'border border-line bg-raised text-foreground'
                      }`}
                    >
                      {isLoading && <Loader2 className="size-4 animate-spin" aria-hidden />}
                      {isCurrent ? 'Plan activo' : plan.ctaLabel}
                    </button>
                  )}
                </div>
              </div>
            )

            if (plan.highlighted) {
              return (
                <div key={plan.id} className="relative overflow-hidden rounded-[28px] p-0.5">
                  <span
                    aria-hidden
                    className="bz-rainbow absolute left-1/2 top-1/2 -ml-[400px] -mt-[400px] size-[800px] [animation:bz-spin_8s_linear_infinite]"
                  />
                  <div className="relative h-full">{cardBody}</div>
                </div>
              )
            }

            return (
              <div
                key={plan.id}
                className="overflow-hidden rounded-[28px] border border-line bg-surface/90"
              >
                {cardBody}
              </div>
            )
          })}
        </div>
      </section>

      {/* Recargas puntuales */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-2xl font-extrabold text-foreground">
            Recargas de créditos (pago único)
          </h2>
          <p className="text-sm text-muted">
            ¿Necesitas potencia extra sin cambiar de plan? Compra un paquete y úsalo a tu ritmo.
          </p>
        </div>

        <div className="bz-stagger grid gap-4 md:grid-cols-3">
          {CREDIT_PACKS.map((pack) => {
            const isLoading = loadingTarget === pack.id
            return (
              <article
                key={pack.id}
                className="flex flex-col justify-between rounded-[28px] border border-line bg-surface/90 p-5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-lg font-extrabold text-foreground">
                      {pack.name}
                    </h3>
                    {pack.badge && (
                      <span
                        className="bz-tint rounded-full px-2.5 py-0.5 text-xs font-bold"
                        style={{ '--c': '#5eead4' } as CSSProperties}
                      >
                        {pack.badge}
                      </span>
                    )}
                  </div>
                  <div className="mt-3 flex items-baseline justify-between gap-2">
                    <span className="font-display text-3xl font-extrabold tabular-nums text-foreground">
                      +{pack.credits}{' '}
                      <span className="text-xs font-semibold text-muted">créditos</span>
                    </span>
                    <span className="font-display text-xl font-extrabold tabular-nums text-accent">
                      ${pack.priceMxn} MXN
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-muted">{pack.description}</p>
                </div>

                <button
                  type="button"
                  disabled={loadingTarget !== null}
                  onClick={() => void startCheckout({ kind: 'credits', packId: pack.id }, pack.id)}
                  className="bz-press mt-5 inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-line bg-raised px-4 text-sm font-bold text-foreground disabled:opacity-45"
                >
                  {isLoading ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                  ) : (
                    <CreditCard className="size-4 text-accent" aria-hidden />
                  )}
                  Comprar paquete
                </button>
              </article>
            )
          })}
        </div>
      </section>

      {/* Historial de Movimientos */}
      <section className="overflow-hidden rounded-[28px] border border-line bg-surface/90">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4 sm:px-6">
          <h2 className="font-display text-xl font-extrabold text-foreground">
            Historial de movimientos
          </h2>
          <span className="rounded-full border border-line bg-raised px-3 py-1 text-xs font-bold text-muted">
            Últimos {transactions.length} registros
          </span>
        </div>

        {transactions.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted">
            Aún no hay movimientos registrados en tu cuenta.
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {transactions.map((tx) => {
              const isCredit = tx.amount > 0
              return (
                <li
                  key={tx.id}
                  className="flex items-center justify-between gap-3 px-5 py-4 transition-colors hover:bg-raised/40 sm:px-6"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span
                      className="bz-tint grid size-10 shrink-0 place-items-center rounded-full"
                      style={{ '--c': isCredit ? '#5eead4' : '#b9a4ff' } as CSSProperties}
                    >
                      {isCredit ? (
                        <ArrowDownLeft className="size-4" aria-hidden />
                      ) : (
                        <ArrowUpRight className="size-4" aria-hidden />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="line-clamp-2 text-sm font-bold text-foreground">
                        {cleanDescription(tx.description)}
                      </p>
                      <p className="text-xs text-muted">
                        {new Date(tx.createdAt).toLocaleString('es-MX')} · Saldo: {tx.balanceAfter}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 font-display text-base font-extrabold tabular-nums ${
                      isCredit ? 'text-accent' : 'text-foreground'
                    }`}
                  >
                    {isCredit ? '+' : ''}
                    {tx.amount}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
