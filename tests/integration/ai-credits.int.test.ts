/** Cobro de créditos de IA. Solo corre con TEST_DATABASE_URL (nunca producción). */
import { PrismaClient } from '@prisma/client'
import { afterAll, describe, expect, it } from 'vitest'
import { chargeCredits, refundCredits } from '@/lib/billing/ai-credits'
import { ensureAppUser } from '@/lib/business/provision'

const url = process.env.TEST_DATABASE_URL
const db = url ? new PrismaClient({ datasources: { db: { url } } }) : null

describe.skipIf(!db)('créditos de IA (integración)', () => {
  const tag = `cred-${Date.now()}`
  afterAll(async () => {
    await db!.creditTransaction.deleteMany({ where: { user: { email: { startsWith: tag } } } })
    await db!.business.deleteMany({ where: { members: { some: { user: { email: { startsWith: tag } } } } } })
    await db!.user.deleteMany({ where: { email: { startsWith: tag } } })
    await db!.$disconnect()
  })

  it('una cuenta nueva no puede gastar; con saldo cobra, no queda negativo y reembolsa', async () => {
    const user = await ensureAppUser(db!, { id: `${tag}-auth`, email: `${tag}@x.com` })
    const { businessId } = await db!.businessMember.findFirstOrThrow({ where: { userId: user.id } })
    const charge = { businessId, userId: user.id, cost: 1, description: 'prueba' }
    const balance = async () => (await db!.business.findUniqueOrThrow({ where: { id: businessId } })).creditsBalance

    expect(await balance()).toBe(0)
    expect(await chargeCredits(db!, charge)).toBe(false)
    expect(await chargeCredits(db!, { ...charge, cost: 0 })).toBe(false)

    await db!.business.update({ where: { id: businessId }, data: { creditsBalance: 2 } })
    const results = await Promise.all([1, 2, 3, 4].map(() => chargeCredits(db!, charge)))
    expect(results.filter(Boolean)).toHaveLength(2)
    expect(await balance()).toBe(0)

    await refundCredits(db!, charge)
    expect(await balance()).toBe(1)
    expect(await chargeCredits(db!, { ...charge, cost: 0 })).toBe(true)
    expect(await balance()).toBe(1)
  })
})
