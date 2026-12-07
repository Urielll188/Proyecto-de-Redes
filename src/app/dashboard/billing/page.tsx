import type { CSSProperties } from 'react'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Lock } from 'lucide-react'
import { createClient } from '@/utils/supabase/server'
import { getBusinessContext } from '@/lib/business/context'
import { can, ROLE_LABELS } from '@/lib/business/permissions'
import { BillingClient } from '@/components/dashboard/billing/BillingClient'
import {
  getBillingAccountForAuthUser,
  getBillingTransactions,
} from '@/lib/billing/billing-account'

export const dynamic = 'force-dynamic'

interface BillingPageProps {
  searchParams: Promise<{ checkout?: string }>
}

export default async function BillingPage({ searchParams }: BillingPageProps) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const ctx = await getBusinessContext()
  if (!ctx) {
    redirect('/onboarding')
  }

  if (!can(ctx.role, 'billing.manage')) {
    return (
      <div className="mx-auto max-w-xl space-y-4 rounded-[28px] border border-line bg-surface/90 p-8 text-center">
        <div
          className="bz-tint mx-auto grid size-12 place-items-center rounded-[16px]"
          style={{ '--c': '#ffd36b' } as CSSProperties}
        >
          <Lock className="size-5" aria-hidden />
        </div>
        <h1 className="font-display text-2xl font-extrabold text-foreground">
          Solo el dueño administra la facturación
        </h1>
        <p className="text-sm text-muted">
          Tu rol actual en <span className="font-semibold text-foreground">{ctx.business.name}</span> es{' '}
          <span className="font-semibold text-foreground">{ROLE_LABELS[ctx.role]}</span>. Pide al dueño
          del negocio que gestione el plan, los métodos de pago o las recargas de créditos.
        </p>
        <Link
          href="/dashboard"
          className="bz-press inline-flex min-h-11 items-center rounded-full border border-line bg-raised px-5 text-sm font-bold text-foreground"
        >
          Volver al inicio
        </Link>
      </div>
    )
  }

  const account = await getBillingAccountForAuthUser(user.id, ctx.business.id)
  if (!account) {
    redirect('/onboarding')
  }

  const [transactions, params] = await Promise.all([
    getBillingTransactions(account.accountId, 25),
    searchParams,
  ])

  const serializedTransactions = transactions.map((tx) => ({
    id: tx.id,
    amount: tx.amount,
    balanceAfter: tx.balanceAfter,
    type: tx.type,
    description: tx.description,
    createdAt: tx.createdAt.toISOString(),
  }))

  return (
    <BillingClient
      creditsBalance={account.creditsBalance}
      planType={account.planType}
      hasStripeCustomer={Boolean(account.stripeCustomerId)}
      subscriptionExpiresAt={
        account.subscriptionExpiresAt
          ? account.subscriptionExpiresAt.toISOString()
          : null
      }
      stripeConfigured={Boolean(process.env.STRIPE_SECRET_KEY)}
      checkoutStatus={params.checkout}
      transactions={serializedTransactions}
    />
  )
}
