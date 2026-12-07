/** Datos del inicio del panel. Solo corre con TEST_DATABASE_URL (nunca producción). */
import { PrismaClient } from '@prisma/client'
import { afterAll, describe, expect, it } from 'vitest'
import { createBusiness } from '@/lib/business/service'
import { createOffering } from '@/lib/catalog/offerings'
import { createContact } from '@/lib/crm/contacts'
import { createOrder, getMemberForUser, updateOrder } from '@/lib/orders/orders'
import { zonedDateTimeToUtc } from '@/lib/appointments/timezone'
import { getHomeSummary } from '@/lib/home/summary'

const url = process.env.TEST_DATABASE_URL
const db = url ? new PrismaClient({ datasources: { db: { url } } }) : null

describe.skipIf(!db)('inicio del panel (integración)', () => {
  const tag = `home-${Date.now()}`

  afterAll(async () => {
    await db!.order.deleteMany({ where: { business: { name: { startsWith: tag } } } })
    await db!.conversation.deleteMany({ where: { business: { name: { startsWith: tag } } } })
    await db!.contact.deleteMany({ where: { business: { name: { startsWith: tag } } } })
    await db!.offering.deleteMany({ where: { business: { name: { startsWith: tag } } } })
    await db!.business.deleteMany({ where: { name: { startsWith: tag } } })
    await db!.user.deleteMany({ where: { email: { startsWith: tag } } })
    await db!.$disconnect()
  })

  it('suma ventas pagadas por día, cuenta chats en espera y días con clientes, sin contar contactos personales', async () => {
    const owner = await db!.user.create({ data: { email: `${tag}@x.com`, supabaseAuthId: tag, name: 'Dueña' } })
    const biz = await createBusiness(db!, owner.id, { name: `${tag} Libros`, nicheKey: 'tienda', modules: ['pedidos'] })
    const member = await getMemberForUser(db!, biz.id, owner.id)
    const actor = { role: 'OWNER' as const, memberId: member.id }
    const book = await createOffering(db!, biz.id, { name: 'Libro', type: 'PRODUCT', price: 150 })

    const tz = 'America/Mexico_City'
    const now = zonedDateTimeToUtc('2026-12-10', '18:00', tz) // jueves
    const at = (day: string, time = '12:00') => zonedDateTimeToUtc(day, time, tz)

    const ana = await createContact(db!, biz.id, { phone: '5215530009001', name: 'Ana López' })
    const personal = await createContact(db!, biz.id, { phone: '5215530009002', name: 'Mamá' })
    await db!.contact.update({ where: { id: personal.id }, data: { tags: ['personal'] } })

    const sale = async (day: string, qty: number, paid = true) => {
      const o = await createOrder(db!, biz.id, { contactId: ana.id, items: [{ offeringId: book.id, quantity: qty }] }, actor)
      if (paid) await updateOrder(db!, biz.id, o.id, { status: 'PAGADO' }, actor)
      await db!.order.update({ where: { id: o.id }, data: { createdAt: at(day) } })
    }
    await sale('2026-12-10', 2) // hoy: 300
    await sale('2026-12-09', 1) // ayer: 150
    await sale('2026-12-10', 5, false) // sin pagar: no cuenta

    // Ana escribió miércoles y jueves y nadie le contestó; el contacto personal escribió el martes.
    const convAna = await db!.conversation.create({ data: { businessId: biz.id, contactId: ana.id, aiEnabled: false } })
    const convPersonal = await db!.conversation.create({ data: { businessId: biz.id, contactId: personal.id, aiEnabled: false } })
    await db!.message.createMany({
      data: [
        { conversationId: convAna.id, direction: 'ENTRANTE', author: 'CONTACTO', body: 'hola', createdAt: at('2026-12-09') },
        { conversationId: convAna.id, direction: 'ENTRANTE', author: 'CONTACTO', body: '¿precio?', createdAt: at('2026-12-10', '17:00') },
        { conversationId: convPersonal.id, direction: 'ENTRANTE', author: 'CONTACTO', body: 'ven a comer', createdAt: at('2026-12-08') },
      ],
    })
    await db!.contact.update({ where: { id: ana.id }, data: { lastInboundAt: at('2026-12-10', '17:00'), lastOutboundAt: at('2026-12-09', '13:00') } })
    await db!.contact.update({ where: { id: personal.id }, data: { lastInboundAt: at('2026-12-08') } })

    const s = await getHomeSummary(db!, biz.id, tz, now)
    expect(s.salesToday).toBe(300)
    expect(s.changeVsYesterday).toBe(100)
    expect(s.week.map((d) => d.total)).toEqual([0, 0, 0, 0, 0, 150, 300])
    expect(s.waiting).toBe(1)
    expect(s.activeDays.map((d) => d.active)).toEqual([false, false, true, true, false, false, false])
    expect(s.activeDays.findIndex((d) => d.today)).toBe(3)
    expect(s.activeStreak).toBe(2)
    expect(s.feed[0]).toBe('Ana te escribió')
    expect(s.feed.join(' ')).not.toContain('Mamá')
  })
})
