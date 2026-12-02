'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import {
  ArrowLeft,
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
      window.location.href = data.url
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
      window.location.href = data.url
    } catch {
      toast.error('Error de red al abrir el portal de Stripe')
    } finally {
      setLoadingTarget(null)
    }
  }

  return (
    <div className="h-full overflow-y-auto bg-[#050507] text-zinc-100">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-10">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-400">
              Facturación y Créditos
            </p>
            <h1 className="text-3xl font-black tracking-tight text-white mt-1">
              Escala tu motor creativo
            </h1>
            <p className="text-sm text-zinc-400 mt-1">
              Elige una suscripción mensual o recarga créditos sin vencimiento cuando los necesites.
            </p>
          </div>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 self-start sm:self-auto px-4 py-2 rounded-xl border border-zinc-800 bg-zinc-900/70 text-sm font-medium text-zinc-300 hover:text-white hover:border-zinc-700 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Volver al Generador
          </Link>
        </div>

        {/* Estado de pago o configuración */}
        {checkoutStatus === 'success' && (
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-950/30 px-5 py-4 flex items-center gap-3 text-sm text-emerald-200">
            <ShieldCheck className="w-5 h-5 text-emerald-400 flex-shrink-0" />
            <span>
              <strong>¡Pago confirmado!</strong> Si tu saldo aún no refleja los nuevos créditos, recarga la página en unos segundos mientras llega la confirmación de Stripe.
            </span>
          </div>
        )}

        {!stripeConfigured && (
          <div className="rounded-2xl border border-amber-500/30 bg-amber-950/25 px-5 py-4 text-sm text-amber-200">
            <strong>Modo configuración:</strong> Agrega <code className="px-1.5 py-0.5 rounded bg-black/40 text-amber-300">STRIPE_SECRET_KEY</code> y <code className="px-1.5 py-0.5 rounded bg-black/40 text-amber-300">STRIPE_WEBHOOK_SECRET</code> en tu <code className="px-1.5 py-0.5 rounded bg-black/40 text-amber-300">.env</code> para habilitar cobros reales en cualquier despliegue.
          </div>
        )}

        {/* Resumen actual */}
        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/50 p-6 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Saldo disponible
              </span>
              <Sparkles className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="mt-4 flex items-baseline gap-2">
              <span className="text-5xl font-black text-white">{creditsBalance}</span>
              <span className="text-sm text-zinc-400">créditos IA</span>
            </div>
            <p className="text-xs text-zinc-500 mt-3">
              Usables en copys CMO, fotos de estudio, banners y difusión.
            </p>
          </div>

          <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/50 p-6 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Plan activo
              </span>
              <Zap className="w-4 h-4 text-cyan-400" />
            </div>
            <div className="mt-4">
              <span className="text-2xl font-bold text-white">
                {formatPlanLabel(planType)}
              </span>
              {subscriptionExpiresAt && (
                <p className="text-xs text-zinc-400 mt-1">
                  Próxima renovación:{' '}
                  {new Date(subscriptionExpiresAt).toLocaleDateString('es-MX', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })}
                </p>
              )}
            </div>
            <p className="text-xs text-zinc-500 mt-3">
              Cambia de plan o cancela cuando quieras sin plazos forzosos.
            </p>
          </div>

          <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/50 p-6 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Facturas y tarjetas
              </span>
              <CreditCard className="w-4 h-4 text-blue-400" />
            </div>
            <p className="text-sm text-zinc-400 mt-3">
              Administra tus métodos de pago, descarga recibos o modifica tu suscripción desde el portal seguro de Stripe.
            </p>
            <button
              type="button"
              onClick={openPortal}
              disabled={!hasStripeCustomer || loadingTarget !== null}
              className="mt-4 w-full inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800/80 px-4 py-2.5 text-sm font-semibold text-white hover:bg-zinc-700 disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
            >
              {loadingTarget === 'portal' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ExternalLink className="w-4 h-4" />
              )}
              {hasStripeCustomer ? 'Abrir portal de Stripe' : 'Disponible tras tu primer pago'}
            </button>
          </div>
        </div>

        {/* Planes Mensuales */}
        <section className="space-y-4">
          <div>
            <h2 className="text-xl font-bold text-white">Planes Mensuales</h2>
            <p className="text-sm text-zinc-400">
              Créditos recurrentes + herramientas multi-negocio para crecer de forma constante.
            </p>
          </div>

          <div className="grid gap-5 lg:grid-cols-3">
            {SUBSCRIPTION_PLANS.map((plan) => {
              const isCurrent = planType === plan.id
              const isFree = plan.id === 'FREE_TIER'
              const isLoading = loadingTarget === plan.id

              return (
                <div
                  key={plan.id}
                  className={`relative rounded-2xl p-6 flex flex-col justify-between border transition-all ${
                    plan.highlighted
                      ? 'border-cyan-500/60 bg-gradient-to-b from-cyan-950/30 via-zinc-900/80 to-zinc-900/60 shadow-[0_0_30px_rgba(6,182,212,0.12)]'
                      : 'border-zinc-800/90 bg-zinc-900/50'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-lg font-bold text-white">{plan.name}</h3>
                      {isCurrent ? (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                          Plan actual
                        </span>
                      ) : plan.badge ? (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                          {plan.badge}
                        </span>
                      ) : null}
                    </div>

                    <p className="text-xs text-zinc-400 mt-2">{plan.tagline}</p>

                    <div className="mt-5 flex items-baseline gap-1">
                      <span className="text-4xl font-black text-white">
                        ${plan.monthlyPriceUsd}
                      </span>
                      <span className="text-sm text-zinc-400">USD / mes</span>
                    </div>
                    <p className="text-xs font-medium text-cyan-400 mt-1">
                      Incluye {plan.monthlyCredits} créditos al mes
                    </p>

                    <ul className="mt-5 space-y-2.5">
                      {plan.features.map((feat) => (
                        <li
                          key={feat}
                          className="flex items-start gap-2.5 text-sm text-zinc-300"
                        >
                          <Check className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-6 pt-4 border-t border-zinc-800/80">
                    {isFree ? (
                      <div className="w-full text-center py-2.5 rounded-xl bg-zinc-800/50 text-xs font-semibold text-zinc-400">
                        {isCurrent ? 'Tu plan actual' : 'Incluido por defecto'}
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isCurrent || loadingTarget !== null}
                        onClick={() =>
                          startCheckout(
                            { kind: 'subscription', planId: plan.id as 'PRO_MONTHLY' | 'AGENCY_SCALE' },
                            plan.id
                          )
                        }
                        className={`w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
                          plan.highlighted
                            ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white hover:from-cyan-400 hover:to-blue-500 shadow-lg shadow-cyan-500/20'
                            : 'bg-white text-zinc-950 hover:bg-zinc-200'
                        }`}
                      >
                        {isLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                        {isCurrent ? 'Plan activo' : plan.ctaLabel}
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        {/* Recargas puntuales de créditos */}
        <section className="space-y-4">
          <div>
            <h2 className="text-xl font-bold text-white">Recargas de Créditos (Pago Único)</h2>
            <p className="text-sm text-zinc-400">
              ¿Necesitas potencia extra sin cambiar de plan? Compra un paquete y úsalo a tu ritmo.
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {CREDIT_PACKS.map((pack) => {
              const isLoading = loadingTarget === pack.id
              return (
                <div
                  key={pack.id}
                  className="rounded-2xl border border-zinc-800/90 bg-zinc-900/50 p-5 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-bold text-white">{pack.name}</h3>
                      {pack.badge && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                          {pack.badge}
                        </span>
                      )}
                    </div>
                    <div className="mt-3 flex items-baseline justify-between">
                      <span className="text-2xl font-black text-white">
                        +{pack.credits}{' '}
                        <span className="text-xs font-medium text-zinc-400">créditos</span>
                      </span>
                      <span className="text-lg font-bold text-cyan-400">
                        ${pack.priceUsd} USD
                      </span>
                    </div>
                    <p className="text-xs text-zinc-400 mt-2">{pack.description}</p>
                  </div>

                  <button
                    type="button"
                    disabled={loadingTarget !== null}
                    onClick={() =>
                      startCheckout({ kind: 'credits', packId: pack.id }, pack.id)
                    }
                    className="mt-5 w-full inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800 hover:bg-zinc-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors disabled:opacity-50"
                  >
                    {isLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CreditCard className="w-4 h-4" />
                    )}
                    Comprar paquete
                  </button>
                </div>
              )
            })}
          </div>
        </section>

        {/* Historial de Movimientos */}
        <section className="rounded-2xl border border-zinc-800/90 bg-zinc-900/50 overflow-hidden">
          <div className="border-b border-zinc-800/80 px-6 py-4 flex items-center justify-between">
            <h2 className="font-bold text-white">Historial de Movimientos</h2>
            <span className="text-xs text-zinc-500">Últimos {transactions.length} registros</span>
          </div>

          {transactions.length === 0 ? (
            <div className="p-10 text-center text-zinc-500 text-sm">
              Aún no hay movimientos registrados en tu cuenta.
            </div>
          ) : (
            <ul className="divide-y divide-zinc-800/70">
              {transactions.map((tx) => {
                const isCredit = tx.amount > 0
                return (
                  <li
                    key={tx.id}
                    className="flex items-center justify-between px-6 py-4 hover:bg-zinc-800/30 transition-colors"
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      <div
                        className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full border ${
                          isCredit
                            ? 'bg-emerald-950/50 border-emerald-500/30 text-emerald-400'
                            : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                        }`}
                      >
                        {isCredit ? (
                          <ArrowDownLeft className="w-4 h-4" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-zinc-200 truncate">
                          {cleanDescription(tx.description)}
                        </p>
                        <p className="text-xs text-zinc-500">
                          {new Date(tx.createdAt).toLocaleString('es-MX')} · Saldo: {tx.balanceAfter}
                        </p>
                      </div>
                    </div>
                    <div
                      className={`text-sm font-bold flex-shrink-0 ml-4 ${
                        isCredit ? 'text-emerald-400' : 'text-zinc-300'
                      }`}
                    >
                      {isCredit ? '+' : ''}
                      {tx.amount}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
