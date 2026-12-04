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
      <div className="mx-auto max-w-xl rounded-2xl border border-white/10 bg-white/[0.03] p-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 flex items-center justify-center mx-auto">
          <Lock className="w-5 h-5" />
        </div>
        <h1 className="text-xl font-bold text-white">Solo el dueño administra la facturación</h1>
        <p className="text-sm text-zinc-400">
          Tu rol actual en <span className="text-zinc-200 font-medium">{ctx.business.name}</span> es{' '}
          <span className="text-zinc-200 font-medium">{ROLE_LABELS[ctx.role]}</span>. Pide al dueño
          del negocio que gestione el plan, los métodos de pago o las recargas de créditos.
        </p>
        <Link
          href="/dashboard"
          className="inline-flex items-center px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-medium text-white transition-colors"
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
