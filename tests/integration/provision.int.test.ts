/** Alta automática de usuario + negocio inicial. Solo corre con TEST_DATABASE_URL (nunca producción). */
import { PrismaClient } from '@prisma/client'
import { afterAll, describe, expect, it } from 'vitest'
import { ensureAppUser } from '@/lib/business/provision'

const url = process.env.TEST_DATABASE_URL
const db = url ? new PrismaClient({ datasources: { db: { url } } }) : null

describe.skipIf(!db)('ensureAppUser (integración)', () => {
  const tag = `prov-${Date.now()}`
  afterAll(async () => {
    await db!.business.deleteMany({ where: { members: { some: { user: { email: { startsWith: tag } } } } } })
    await db!.user.deleteMany({ where: { email: { startsWith: tag } } })
    await db!.$disconnect()
  })

  it('crea usuario y un solo negocio aunque se llame varias veces', async () => {
    const auth = { id: `${tag}-auth`, email: `${tag}@X.com`, user_metadata: { full_name: 'Ana' } }
    const [a, b] = await Promise.all([ensureAppUser(db!, auth), ensureAppUser(db!, auth)])
    expect(a.id).toBe(b.id)
    await ensureAppUser(db!, auth)
    const m = await db!.businessMember.findMany({ where: { userId: a.id }, include: { business: true } })
    expect(m).toHaveLength(1)
    expect(m[0]).toMatchObject({ role: 'OWNER', business: { name: 'Negocio de Ana', nicheKey: 'general' } })
    expect(a.email).toBe(`${tag}@x.com`)
  })
})
