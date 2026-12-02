import { createClient } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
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

  const account = await getBillingAccountForAuthUser(user.id)
  if (!account) {
    redirect('/login')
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
