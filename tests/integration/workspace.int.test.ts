/**
 * Pruebas de integración Fase 1b: invitaciones (tokenHash), catálogo (Offering) y CRM (Contact).
 * Solo corren si TEST_DATABASE_URL está definida (nunca apuntar a producción).
 */
import { PrismaClient } from '@prisma/client'
import { afterAll, describe, expect, it } from 'vitest'
import { createBusiness, getMemberRole } from '@/lib/business/service'
import { acceptBusinessInvite, createBusinessInvite, hashInviteToken } from '@/lib/team/invites'
import { createOffering, deleteOffering, listOfferings, updateOffering } from '@/lib/catalog/offerings'
import { createContact, deleteContact, listContacts, updateContact } from '@/lib/crm/contacts'

const url = process.env.TEST_DATABASE_URL
const db = url ? new PrismaClient({ datasources: { db: { url } } }) : null

describe.skipIf(!db)('workspace multi-negocio Fase 1b (integración)', () => {
  const tag = `ws-${Date.now()}`

  afterAll(async () => {
    await db!.user.deleteMany({ where: { email: { startsWith: tag } } })
    await db!.business.deleteMany({ where: { name: { startsWith: tag } } })
    await db!.$disconnect()
  })

  it('crea invitación guardando solo tokenHash, bloquea correo distinto y acepta con el correo correcto', async () => {
    const owner = await db!.user.create({
      data: { email: `${tag}-owner@x.com`, supabaseAuthId: `${tag}-owner` },
    })
    const invitee = await db!.user.create({
      data: { email: `${tag}-seller@x.com`, supabaseAuthId: `${tag}-seller` },
    })
    const intruder = await db!.user.create({
      data: { email: `${tag}-intruder@x.com`, supabaseAuthId: `${tag}-intruder` },
    })

    const biz = await createBusiness(db!, owner.id, { name: `${tag} Clínica`, nicheKey: 'consultorio' })

    const { invite, rawToken } = await createBusinessInvite(db!, {
      businessId: biz.id,
      invitedById: owner.id,
      actorRole: 'OWNER',
      email: invitee.email,
      role: 'SELLER',
    })

    // Verifica que en DB solo se guardó el hash y no el token plano
    const stored = await db!.businessInvite.findUnique({ where: { id: invite.id } })
    expect(stored?.tokenHash).toBe(hashInviteToken(rawToken))
    expect(stored?.tokenHash).not.toBe(rawToken)

    // Otro usuario no puede aceptar con el mismo enlace
    await expect(
      acceptBusinessInvite(db!, {
        rawToken,
        userId: intruder.id,
        userEmail: intruder.email,
      })
    ).rejects.toThrow(/enviada para/)

    // El invitado correcto sí entra con rol SELLER
    const accepted = await acceptBusinessInvite(db!, {
      rawToken,
      userId: invitee.id,
      userEmail: invitee.email,
    })
    expect(accepted.businessId).toBe(biz.id)
    expect(accepted.role).toBe('SELLER')
    expect(await getMemberRole(db!, invitee.id, biz.id)).toBe('SELLER')

    // Reutilizar el enlace falla
    await expect(
      acceptBusinessInvite(db!, {
        rawToken,
        userId: invitee.id,
        userEmail: invitee.email,
      })
    ).rejects.toThrow(/ya fue utilizada/)
  })

  it('aísla catálogo (Offering) y contactos (Contact) por negocio', async () => {
    const owner = await db!.user.create({
      data: { email: `${tag}-cat@x.com`, supabaseAuthId: `${tag}-cat` },
    })
    const b1 = await createBusiness(db!, owner.id, { name: `${tag} Tienda 1`, nicheKey: 'tienda' })
    const b2 = await createBusiness(db!, owner.id, { name: `${tag} Tienda 2`, nicheKey: 'tienda' })

    const prod = await createOffering(db!, b1.id, {
      name: 'Paquete Inicial',
      type: 'PRODUCT',
      price: 1200,
      compareAtPrice: 1500,
    })
    expect((await listOfferings(db!, b1.id)).map((o) => o.id)).toContain(prod.id)
    expect((await listOfferings(db!, b2.id)).length).toBe(0)

    // Negocio 2 no puede editar ni borrar elemento de Negocio 1
    expect(await updateOffering(db!, b2.id, prod.id, { price: 1 })).toBeNull()
    expect(await deleteOffering(db!, b2.id, prod.id)).toBe(false)

    // Negocio 1 sí puede actualizar y eliminar
    const updated = await updateOffering(db!, b1.id, prod.id, { isActive: false })
    expect(updated?.isActive).toBe(false)
    expect(await deleteOffering(db!, b1.id, prod.id)).toBe(true)

    // CRM Contactos
    const c1 = await createContact(db!, b1.id, {
      phone: '+52 1 55 1111 2222',
      name: 'Laura Gómez',
      area: 'CDMX',
      tags: ['VIP'],
    })
    expect((await listContacts(db!, b1.id, { search: 'Laura' })).length).toBe(1)
    expect((await listContacts(db!, b2.id)).length).toBe(0)
    expect(await updateContact(db!, b2.id, c1.id, { stage: 'CLIENTE' })).toBeNull()

    const c1Updated = await updateContact(db!, b1.id, c1.id, { stage: 'INTERESADO', optedOut: true })
    expect(c1Updated?.stage).toBe('INTERESADO')
    expect(c1Updated?.optedOut).toBe(true)
    expect(c1Updated?.optedOutAt).not.toBeNull()
    expect(await deleteContact(db!, b1.id, c1.id)).toBe(true)
  })
})
