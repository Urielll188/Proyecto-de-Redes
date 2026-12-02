/**
 * Pruebas contra una base Postgres real. Solo corren si TEST_DATABASE_URL está definida
 * (nunca apuntarla a producción: las pruebas crean y borran datos).
 */
import { PrismaClient } from '@prisma/client'
import { afterAll, describe, expect, it } from 'vitest'
import { createBusiness, getMemberRole, listMemberships } from '@/lib/business/service'

const url = process.env.TEST_DATABASE_URL
const db = url ? new PrismaClient({ datasources: { db: { url } } }) : null

describe.skipIf(!db)('núcleo multi-negocio (integración)', () => {
  const tag = `it-${Date.now()}`
  afterAll(async () => {
    await db!.user.deleteMany({ where: { email: { startsWith: tag } } })
    await db!.business.deleteMany({ where: { name: { startsWith: tag } } })
    await db!.$disconnect()
  })

  it('crea negocio con dueño y módulos del giro; otro usuario no tiene acceso', async () => {
    const owner = await db!.user.create({ data: { email: `${tag}-a@x.com`, supabaseAuthId: `${tag}-a` } })
    const stranger = await db!.user.create({ data: { email: `${tag}-b@x.com`, supabaseAuthId: `${tag}-b` } })

    const b = await createBusiness(db!, owner.id, { name: `${tag} Consultorio`, nicheKey: 'consultorio' })
    expect(b.kind).toBe('SERVICES')
    expect(b.enabledModules).toContain('agenda')

    expect(await getMemberRole(db!, owner.id, b.id)).toBe('OWNER')
    expect(await getMemberRole(db!, stranger.id, b.id)).toBeNull()
    expect((await listMemberships(db!, owner.id)).map((m) => m.business.id)).toContain(b.id)
  })

  it('un teléfono no se repite dentro del mismo negocio pero sí entre negocios', async () => {
    const u = await db!.user.create({ data: { email: `${tag}-c@x.com`, supabaseAuthId: `${tag}-c` } })
    const b1 = await createBusiness(db!, u.id, { name: `${tag} Uno`, nicheKey: 'tienda' })
    const b2 = await createBusiness(db!, u.id, { name: `${tag} Dos`, nicheKey: 'tienda' })
    await db!.contact.create({ data: { businessId: b1.id, phone: '5215500000000' } })
    await db!.contact.create({ data: { businessId: b2.id, phone: '5215500000000' } })
    await expect(db!.contact.create({ data: { businessId: b1.id, phone: '5215500000000' } })).rejects.toThrow()
  })
})
