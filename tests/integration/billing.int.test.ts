/** Créditos y plan por negocio. Solo corre con TEST_DATABASE_URL (nunca producción). */
import { afterAll, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }))
vi.mock('@/utils/supabase/server', () => ({ createClient: async () => ({}) }))

const url = process.env.TEST_DATABASE_URL
if (url) process.env.DATABASE_URL = url

describe.skipIf(!url)('facturación por negocio (integración)', async () => {
  const { prisma } = await import('@/lib/prisma')
  const billing = await import('@/lib/billing/billing-account')
  const { createBusiness } = await import('@/lib/business/service')
  const tag = `bill-${Date.now()}`

  afterAll(async () => {
    await prisma.business.deleteMany({ where: { name: { startsWith: tag } } })
    await prisma.user.deleteMany({ where: { email: { startsWith: tag } } })
    await prisma.$disconnect()
  })

  it('acredita al negocio una sola vez aunque Stripe repita el evento', async () => {
    const owner = await prisma.user.create({ data: { email: `${tag}-o@x.com`, supabaseAuthId: `${tag}-o` } })
    const b = await createBusiness(prisma, owner.id, { name: `${tag} Tienda`, nicheKey: 'tienda' })
    const args = { accountId: owner.id, businessId: b.id, credits: 50, kind: 'credits' as const, planId: null, idempotencyMarker: `[cs_${tag}]` }
    await billing.applyCheckoutFulfillment(args)
    await billing.applyCheckoutFulfillment(args)
    const after = await prisma.business.findUniqueOrThrow({ where: { id: b.id } })
    expect(after.creditsBalance).toBe(60)
    expect(after.planType).toBe('PAY_AS_YOU_GO')
    expect(await billing.getBillingTransactions(b.id)).toHaveLength(1)
  })

  it('solo el dueño ve la cuenta de facturación; un vendedor o un extraño no', async () => {
    const owner = await prisma.user.create({ data: { email: `${tag}-a@x.com`, supabaseAuthId: `${tag}-a` } })
    const seller = await prisma.user.create({ data: { email: `${tag}-s@x.com`, supabaseAuthId: `${tag}-s` } })
    const stranger = await prisma.user.create({ data: { email: `${tag}-z@x.com`, supabaseAuthId: `${tag}-z` } })
    const b = await createBusiness(prisma, owner.id, { name: `${tag} Taller`, nicheKey: 'taller' })
    await prisma.businessMember.create({ data: { businessId: b.id, userId: seller.id, role: 'SELLER' } })

    expect((await billing.getBillingAccountForAuthUser(`${tag}-a`, b.id))?.businessId).toBe(b.id)
    expect(await billing.getBillingAccountForAuthUser(`${tag}-s`, b.id)).toBeNull()
    expect(await billing.getBillingAccountForAuthUser(`${tag}-z`, b.id)).toBeNull()
  })
})
