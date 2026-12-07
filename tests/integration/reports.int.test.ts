/**
 * Pruebas de integración del módulo de Reportes (ventas, ticket promedio, más vendidos, comisiones y citas).
 * Solo corren si TEST_DATABASE_URL está definida (nunca apuntar a producción).
 */
import { PrismaClient } from '@prisma/client'
import { afterAll, describe, expect, it } from 'vitest'
import { createBusiness } from '@/lib/business/service'
import { createOffering } from '@/lib/catalog/offerings'
import { createContact } from '@/lib/crm/contacts'
import { createOrder, getMemberForUser, updateOrder } from '@/lib/orders/orders'
import { createAppointment, updateAppointment } from '@/lib/appointments/appointments'
import { getBusinessReport } from '@/lib/reports/reports'
import { zonedDateTimeToUtc } from '@/lib/appointments/timezone'

const url = process.env.TEST_DATABASE_URL
const db = url ? new PrismaClient({ datasources: { db: { url } } }) : null

describe.skipIf(!db)('módulo de Reportes (integración)', () => {
  const tag = `rep-${Date.now()}`

  afterAll(async () => {
    await db!.order.deleteMany({ where: { business: { name: { startsWith: tag } } } })
    await db!.appointment.deleteMany({ where: { business: { name: { startsWith: tag } } } })
    await db!.contact.deleteMany({ where: { business: { name: { startsWith: tag } } } })
    await db!.offering.deleteMany({ where: { business: { name: { startsWith: tag } } } })
    await db!.business.deleteMany({ where: { name: { startsWith: tag } } })
    await db!.user.deleteMany({ where: { email: { startsWith: tag } } })
    await db!.$disconnect()
  })

  it('calcula ventas cobradas, pedidos, ticket promedio, más vendido, comisiones y citas reales por periodo', async () => {
    const owner = await db!.user.create({
      data: { email: `${tag}-owner@x.com`, supabaseAuthId: `${tag}-owner`, name: 'Lucía Dueña' },
    })
    const sellerUser = await db!.user.create({
      data: { email: `${tag}-seller@x.com`, supabaseAuthId: `${tag}-seller`, name: 'Mateo Ventas' },
    })

    const biz = await createBusiness(db!, owner.id, {
      name: `${tag} Negocio`,
      nicheKey: 'tienda',
      modules: ['pedidos', 'agenda', 'administracion'],
    })
    const otherBiz = await createBusiness(db!, owner.id, {
      name: `${tag} Otro Negocio`,
      nicheKey: 'tienda',
      modules: ['pedidos', 'agenda', 'administracion'],
    })

    const ownerMember = await getMemberForUser(db!, biz.id, owner.id)
    const otherOwnerMember = await getMemberForUser(db!, otherBiz.id, owner.id)
    const sellerMember = await db!.businessMember.create({
      data: { businessId: biz.id, userId: sellerUser.id, role: 'SELLER' },
    })

    const prod1 = await createOffering(db!, biz.id, { name: 'Paquete A', type: 'PRODUCT', price: 500 })
    const prod2 = await createOffering(db!, biz.id, { name: 'Paquete B', type: 'PRODUCT', price: 200 })
    const otherProd = await createOffering(db!, otherBiz.id, { name: 'Ajeno', type: 'PRODUCT', price: 9999 })

    const contact = await createContact(db!, biz.id, { phone: '5215530004001', name: 'Cliente Uno' })
    const otherContact = await createContact(db!, otherBiz.id, { phone: '5215530004002', name: 'Cliente Ajeno' })

    const tz = 'America/Mexico_City'
    const fixedNow = zonedDateTimeToUtc('2026-12-20', '14:00', tz)
    const todayNoon = zonedDateTimeToUtc('2026-12-20', '12:00', tz)
    const fiveDaysAgo = zonedDateTimeToUtc('2026-12-15', '12:00', tz)
    const twentyDaysAgo = zonedDateTimeToUtc('2026-11-30', '12:00', tz)

    // Pedido 1 (hoy, PAGADO): 2x Paquete A (1000), comisión 100 para Mateo
    const o1 = await createOrder(
      db!,
      biz.id,
      {
        contactId: contact.id,
        items: [{ offeringId: prod1.id, quantity: 2 }],
        assignedToId: sellerMember.id,
        commission: 100,
      },
      { role: 'OWNER', memberId: ownerMember.id }
    )
    await updateOrder(db!, biz.id, o1.id, { status: 'PAGADO' }, { role: 'OWNER', memberId: ownerMember.id })
    await db!.order.update({ where: { id: o1.id }, data: { createdAt: todayNoon } })

    // Pedido 2 (hace 5 días, PAGADO): 1x Paquete A + 3x Paquete B (1100), comisión 50 para Lucía
    const o2 = await createOrder(
      db!,
      biz.id,
      {
        contactId: contact.id,
        items: [
          { offeringId: prod1.id, quantity: 1 },
          { offeringId: prod2.id, quantity: 3 },
        ],
        assignedToId: ownerMember.id,
        commission: 50,
      },
      { role: 'OWNER', memberId: ownerMember.id }
    )
    await updateOrder(db!, biz.id, o2.id, { status: 'PAGADO' }, { role: 'OWNER', memberId: ownerMember.id })
    await db!.order.update({ where: { id: o2.id }, data: { createdAt: fiveDaysAgo } })

    // Pedido 3 (hoy, CANCELADO): no debe contar en ventas ni en más vendidos ni en comisiones
    const o3 = await createOrder(
      db!,
      biz.id,
      {
        contactId: contact.id,
        items: [{ offeringId: prod2.id, quantity: 99 }],
        assignedToId: sellerMember.id,
        commission: 999,
      },
      { role: 'OWNER', memberId: ownerMember.id }
    )
    await updateOrder(db!, biz.id, o3.id, { status: 'CANCELADO' }, { role: 'OWNER', memberId: ownerMember.id })
    await db!.order.update({ where: { id: o3.id }, data: { createdAt: todayNoon } })

    // Pedido 4 (hace 20 días, PAGADO): solo aparece en 30d
    const o4 = await createOrder(
      db!,
      biz.id,
      {
        contactId: contact.id,
        items: [{ offeringId: prod2.id, quantity: 2 }],
        assignedToId: sellerMember.id,
        commission: 40,
      },
      { role: 'OWNER', memberId: ownerMember.id }
    )
    await updateOrder(db!, biz.id, o4.id, { status: 'PAGADO' }, { role: 'OWNER', memberId: ownerMember.id })
    await db!.order.update({ where: { id: o4.id }, data: { createdAt: twentyDaysAgo } })

    // Pedido en otro negocio hoy (NO debe contaminar)
    const otherOrder = await createOrder(
      db!,
      otherBiz.id,
      { contactId: otherContact.id, items: [{ offeringId: otherProd.id, quantity: 1 }] },
      { role: 'OWNER', memberId: otherOwnerMember.id }
    )
    await updateOrder(
      db!,
      otherBiz.id,
      otherOrder.id,
      { status: 'PAGADO' },
      { role: 'OWNER', memberId: otherOwnerMember.id }
    )
    await db!.order.update({ where: { id: otherOrder.id }, data: { createdAt: todayNoon } })

    // Citas: 1 completada hoy, 1 cancelada hoy, 1 no asistió hace 5 días
    const a1 = await createAppointment(db!, biz.id, tz, {
      contactId: contact.id,
      date: '2026-12-20',
      time: '09:00',
    })
    await updateAppointment(db!, biz.id, tz, a1.id, { status: 'COMPLETADA' })

    const a2 = await createAppointment(db!, biz.id, tz, {
      contactId: contact.id,
      date: '2026-12-20',
      time: '10:00',
    })
    await updateAppointment(db!, biz.id, tz, a2.id, { status: 'CANCELADA' })

    const a3 = await createAppointment(db!, biz.id, tz, {
      contactId: contact.id,
      date: '2026-12-15',
      time: '11:00',
    })
    await updateAppointment(db!, biz.id, tz, a3.id, { status: 'NO_ASISTIO' })

    // Reporte HOY
    const repHoy = await getBusinessReport(db!, biz.id, tz, 'hoy', fixedNow)
    expect(repHoy.hasAnyActivity).toBe(true)
    expect(repHoy.orders.total).toBe(2) // o1 + o3 (cancelado)
    expect(repHoy.orders.paidCount).toBe(1)
    expect(repHoy.orders.cancelledCount).toBe(1)
    expect(repHoy.orders.paidRevenue).toBe(1000)
    expect(repHoy.orders.averageTicket).toBe(1000)
    expect(repHoy.topItems).toHaveLength(1)
    expect(repHoy.topItems[0]).toMatchObject({ name: 'Paquete A', quantitySold: 2, revenue: 1000 })
    expect(repHoy.commissions.totalCommission).toBe(100)
    expect(repHoy.appointments).toMatchObject({ total: 2, completed: 1, lost: 1, cancelled: 1, noShow: 0 })

    // Reporte 7 DÍAS
    const rep7 = await getBusinessReport(db!, biz.id, tz, '7d', fixedNow)
    expect(rep7.orders.paidCount).toBe(2)
    expect(rep7.orders.paidRevenue).toBe(2100)
    expect(rep7.orders.averageTicket).toBe(1050)
    expect(rep7.topItems.map((i) => [i.name, i.quantitySold])).toEqual([
      ['Paquete A', 3],
      ['Paquete B', 3],
    ])
    expect(rep7.commissions.totalCommission).toBe(150)
    expect(rep7.commissions.byMember.map((m) => [m.name, m.totalCommission])).toEqual([
      ['Mateo Ventas', 100],
      ['Lucía Dueña', 50],
    ])
    expect(rep7.appointments).toMatchObject({ total: 3, completed: 1, lost: 2, cancelled: 1, noShow: 1 })

    // Reporte 30 DÍAS (incluye o4)
    const rep30 = await getBusinessReport(db!, biz.id, tz, '30d', fixedNow)
    expect(rep30.orders.paidCount).toBe(3)
    expect(rep30.orders.paidRevenue).toBe(2500)
    expect(rep30.commissions.totalCommission).toBe(190)

    // Negocio vacío devuelve todo en cero/null y sin datos falsos
    const emptyBiz = await createBusiness(db!, owner.id, {
      name: `${tag} Vacío`,
      nicheKey: 'tienda',
    })
    const repEmpty = await getBusinessReport(db!, emptyBiz.id, tz, '7d', fixedNow)
    expect(repEmpty.hasAnyActivity).toBe(false)
    expect(repEmpty.orders.total).toBe(0)
    expect(repEmpty.orders.paidRevenue).toBe(0)
    expect(repEmpty.orders.averageTicket).toBeNull()
    expect(repEmpty.topItems).toEqual([])
    expect(repEmpty.commissions.byMember).toEqual([])
    expect(repEmpty.appointments.total).toBe(0)
  })
})
