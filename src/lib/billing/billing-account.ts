import { cookies } from 'next/headers'
import { PlanType } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { getSubscriptionPlan } from '@/lib/billing/plans'
import { ACTIVE_BUSINESS_COOKIE } from '@/lib/business/context'
import { can } from '@/lib/business/permissions'

/**
 * Capa única de persistencia de facturación y créditos.
 * El plan, los créditos y el cliente de Stripe pertenecen al NEGOCIO (`Business`),
 * no al usuario. `accountId` === `businessId` (se conserva por compatibilidad con los llamadores).
 */

export interface BillingTransactionRecord {
  id: string
  amount: number
  balanceAfter: number
  type: string
  description: string
  createdAt: Date
}

export interface BillingAccountSnapshot {
  /** Igual a businessId */
  accountId: string
  businessId: string
  /** Usuario que está operando (el que paga) */
  userId: string
  email: string
  name: string | null
  planType: PlanType
  creditsBalance: number
  stripeCustomerId: string | null
  subscriptionExpiresAt: Date | null
}

const SUBSCRIPTION_DAYS_MS = 31 * 24 * 60 * 60 * 1000

/**
 * Cuenta de facturación del negocio activo (o del pedido explícitamente) para el usuario autenticado.
 * Devuelve null si el usuario no pertenece al negocio o su rol no puede administrar la facturación.
 */
export async function getBillingAccountForAuthUser(
  supabaseAuthId: string,
  requestedBusinessId?: string
): Promise<BillingAccountSnapshot | null> {
  const user = await prisma.user.findUnique({
    where: { supabaseAuthId },
    select: { id: true, email: true, name: true },
  })
  if (!user) return null

  const wanted = requestedBusinessId || (await cookies()).get(ACTIVE_BUSINESS_COOKIE)?.value
  const memberships = await prisma.businessMember.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: 'asc' },
    include: { business: true },
  })
  const membership = requestedBusinessId
    ? memberships.find((m) => m.businessId === requestedBusinessId)
    : memberships.find((m) => m.businessId === wanted) ?? memberships[0]

  if (!membership || !can(membership.role, 'billing.manage')) return null
  const b = membership.business

  return {
    accountId: b.id,
    businessId: b.id,
    userId: user.id,
    email: user.email,
    name: b.name,
    planType: b.planType,
    creditsBalance: b.creditsBalance,
    stripeCustomerId: b.stripeCustomerId,
    subscriptionExpiresAt: b.subscriptionExpiresAt,
  }
}

export async function getBillingTransactions(
  businessId: string,
  limit = 25
): Promise<BillingTransactionRecord[]> {
  return prisma.creditTransaction.findMany({
    where: { businessId },
    orderBy: { createdAt: 'desc' },
    take: limit,
    select: { id: true, amount: true, balanceAfter: true, type: true, description: true, createdAt: true },
  })
}

export async function attachStripeCustomerId(businessId: string, stripeCustomerId: string): Promise<void> {
  await prisma.business.update({ where: { id: businessId }, data: { stripeCustomerId } })
}

/** Usuario al que se atribuyen los movimientos automáticos (el dueño más antiguo). */
async function getOwnerUserId(tx: Pick<typeof prisma, 'businessMember'>, businessId: string): Promise<string | null> {
  const owner = await tx.businessMember.findFirst({
    where: { businessId, role: 'OWNER' },
    orderBy: { createdAt: 'asc' },
    select: { userId: true },
  })
  return owner?.userId ?? null
}

export async function applyCheckoutFulfillment(params: {
  /** Usuario que pagó (metadata.userId); en sesiones antiguas puede ser el businessId */
  accountId: string
  businessId?: string
  credits: number
  kind: 'subscription' | 'credits'
  planId: PlanType | null
  stripeCustomerId?: string
  idempotencyMarker: string
}): Promise<void> {
  const { credits, kind, planId, stripeCustomerId, idempotencyMarker } = params
  const businessId = params.businessId || params.accountId

  await prisma.$transaction(async (tx) => {
    const alreadyProcessed = await tx.creditTransaction.findFirst({
      where: { businessId, description: { contains: idempotencyMarker } },
      select: { id: true },
    })
    if (alreadyProcessed) return

    const business = await tx.business.findUnique({ where: { id: businessId }, select: { planType: true } })
    if (!business) return

    const payer = await tx.businessMember.findUnique({
      where: { businessId_userId: { businessId, userId: params.accountId } },
      select: { userId: true },
    })
    const userId = payer?.userId ?? (await getOwnerUserId(tx, businessId))
    if (!userId) return

    const isSubscription = kind === 'subscription' && planId !== null
    const nextPlanType: PlanType = isSubscription
      ? planId
      : business.planType === 'FREE_TIER'
        ? 'PAY_AS_YOU_GO'
        : business.planType

    const updated = await tx.business.update({
      where: { id: businessId },
      data: {
        creditsBalance: { increment: credits },
        planType: nextPlanType,
        ...(stripeCustomerId ? { stripeCustomerId } : {}),
        ...(isSubscription ? { subscriptionExpiresAt: new Date(Date.now() + SUBSCRIPTION_DAYS_MS) } : {}),
      },
    })

    await tx.creditTransaction.create({
      data: {
        businessId,
        userId,
        amount: credits,
        balanceAfter: updated.creditsBalance,
        type: isSubscription ? 'SUBSCRIPTION_GRANT' : 'PURCHASE',
        description: isSubscription
          ? `Suscripción ${planId} (+${credits} crds) ${idempotencyMarker}`
          : `Recarga de créditos vía Stripe (+${credits} crds) ${idempotencyMarker}`,
      },
    })
  })
}

export async function applySubscriptionRenewal(params: {
  stripeCustomerId: string
  idempotencyMarker: string
}): Promise<void> {
  const { stripeCustomerId, idempotencyMarker } = params

  const business = await prisma.business.findUnique({
    where: { stripeCustomerId },
    select: { id: true, planType: true },
  })
  if (!business) return

  const plan = getSubscriptionPlan(business.planType)
  const renewalCredits = plan?.monthlyCredits || 0
  if (renewalCredits <= 0) return

  await prisma.$transaction(async (tx) => {
    const alreadyProcessed = await tx.creditTransaction.findFirst({
      where: { businessId: business.id, description: { contains: idempotencyMarker } },
      select: { id: true },
    })
    if (alreadyProcessed) return

    const userId = await getOwnerUserId(tx, business.id)
    if (!userId) return

    const updated = await tx.business.update({
      where: { id: business.id },
      data: {
        creditsBalance: { increment: renewalCredits },
        subscriptionExpiresAt: new Date(Date.now() + SUBSCRIPTION_DAYS_MS),
      },
    })

    await tx.creditTransaction.create({
      data: {
        businessId: business.id,
        userId,
        amount: renewalCredits,
        balanceAfter: updated.creditsBalance,
        type: 'SUBSCRIPTION_GRANT',
        description: `Renovación mensual ${plan?.name} (+${renewalCredits} crds) ${idempotencyMarker}`,
      },
    })
  })
}

export async function downgradeCancelledSubscription(stripeCustomerId: string): Promise<void> {
  await prisma.business.updateMany({
    where: { stripeCustomerId },
    data: { planType: 'FREE_TIER', subscriptionExpiresAt: null },
  })
}
