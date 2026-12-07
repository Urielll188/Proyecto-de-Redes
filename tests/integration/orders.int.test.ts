/**
 * Pruebas de integración del módulo de Pedidos.
 * Solo corren si TEST_DATABASE_URL está definida (nunca apuntar a producción).
 */
import { PrismaClient } from '@prisma/client'
import { afterAll, describe, expect, it } from 'vitest'
import { createBusiness } from '@/lib/business/service'
import { createOffering, updateOffering } from '@/lib/catalog/offerings'
import { createContact } from '@/lib/crm/contacts'
import {
  OrderError,
  createOrder,
  getMemberForUser,
  getOrderById,
  listOrders,
  updateOrder,
} from '@/lib/orders/orders'

const url = process.env.TEST_DATABASE_URL
const db = url ? new PrismaClient({ datasources: { db: { url } } }) : null

describe.skipIf(!db)('módulo de Pedidos (integración)', () => {
  const tag = `ord-${Date.now()}`

  afterAll(async () => {
    await db!.order.deleteMany({ where: { business: { name: { startsWith: tag } } } })
    await db!.contact.deleteMany({ where: { business: { name: { startsWith: tag } } } })
    await db!.offering.deleteMany({ where: { business: { name: { startsWith: tag } } } })
    await db!.business.deleteMany({ where: { name: { startsWith: tag } } })
    await db!.user.deleteMany({ where: { email: { startsWith: tag } } })
    await db!.$disconnect()
  })

  it('calcula el total en servidor con el precio del catálogo, copia snapshot a OrderItem y recorre estados', async () => {
    const owner = await db!.user.create({
      data: { email: `${tag}-owner@x.com`, supabaseAuthId: `${tag}-owner`, name: 'Ana Dueña' },
    })
    const driverUser = await db!.user.create({
      data: { email: `${tag}-driver@x.com`, supabaseAuthId: `${tag}-driver`, name: 'Carlos Reparto' },
    })

    const biz = await createBusiness(db!, owner.id, {
      name: `${tag} Distribuidora`,
      nicheKey: 'tienda',
      modules: ['pedidos'],
    })
    const ownerMember = await getMemberForUser(db!, biz.id, owner.id)
    const driverMember = await db!.businessMember.create({
      data: { businessId: biz.id, userId: driverUser.id, role: 'OPERATOR' },
    })

    const prodA = await createOffering(db!, biz.id, { name: 'Rollo Malla 20m', type: 'PRODUCT', price: 350.5 })
    const prodB = await createOffering(db!, biz.id, { name: 'Instalación básica', type: 'SERVICE', price: 199 })
    const contact = await createContact(db!, biz.id, {
      phone: '5215510002001',
      name: 'Pedro Morales',
      address: 'Av. Juárez 120',
    })

    // Intento malicioso de mandar total/precio falso: debe ignorarse y calcularse del catálogo
    const order = await createOrder(
      db!,
      biz.id,
      {
        contactId: contact.id,
        items: [
          { offeringId: prodA.id, quantity: 2, unitPrice: 1 },
          { offeringId: prodB.id, quantity: 1, unitPrice: 1 },
        ],
        total: 1,
        assignedToId: driverMember.id,
        deliveryInfo: { address: 'Calle Reforma 45', reference: 'Portón negro' },
        commission: 75.5,
        notes: 'Entregar antes de las 5 pm',
      },
      { role: 'OWNER', memberId: ownerMember.id }
    )

    // 2 * 350.50 + 1 * 199.00 = 900.00
    expect(Number(order.total)).toBe(900)
    expect(order.status).toBe('NUEVO')
    expect(Number(order.commission)).toBe(75.5)
    expect(order.assignedToId).toBe(driverMember.id)
    expect(order.items).toHaveLength(2)
    expect(order.items.find((i) => i.offeringId === prodA.id)?.name).toBe('Rollo Malla 20m')
    expect(Number(order.items.find((i) => i.offeringId === prodA.id)?.unitPrice)).toBe(350.5)

    // Si cambia el precio en catálogo después, el pedido conserva su copia histórica
    await updateOffering(db!, biz.id, prodA.id, { price: 999 })
    const reloaded = await getOrderById(db!, biz.id, order.id, {
      role: 'OWNER',
      memberId: ownerMember.id,
    })
    expect(Number(reloaded?.total)).toBe(900)
    expect(Number(reloaded?.items.find((i) => i.offeringId === prodA.id)?.unitPrice)).toBe(350.5)

    // Transiciones de estado completas
    for (const nextStatus of ['CONFIRMADO', 'EN_RUTA', 'ENTREGADO', 'PAGADO'] as const) {
      const updated = await updateOrder(
        db!,
        biz.id,
        order.id,
        { status: nextStatus },
        { role: 'OWNER', memberId: ownerMember.id }
      )
      expect(updated.status).toBe(nextStatus)
    }
  })

  it('restringe a OPERATOR a ver y actualizar solo sus pedidos asignados, y aísla por negocio', async () => {
    const owner = await db!.user.create({
      data: { email: `${tag}-o2@x.com`, supabaseAuthId: `${tag}-o2` },
    })
    const op1User = await db!.user.create({
      data: { email: `${tag}-op1@x.com`, supabaseAuthId: `${tag}-op1`, name: 'Op Uno' },
    })
    const op2User = await db!.user.create({
      data: { email: `${tag}-op2@x.com`, supabaseAuthId: `${tag}-op2`, name: 'Op Dos' },
    })

    const bizA = await createBusiness(db!, owner.id, { name: `${tag} Negocio A`, nicheKey: 'tienda' })
    const bizB = await createBusiness(db!, owner.id, { name: `${tag} Negocio B`, nicheKey: 'tienda' })

    const ownerA = await getMemberForUser(db!, bizA.id, owner.id)
    const ownerB = await getMemberForUser(db!, bizB.id, owner.id)
    const op1 = await db!.businessMember.create({
      data: { businessId: bizA.id, userId: op1User.id, role: 'OPERATOR' },
    })
    const op2 = await db!.businessMember.create({
      data: { businessId: bizA.id, userId: op2User.id, role: 'OPERATOR' },
    })

    const prodA = await createOffering(db!, bizA.id, { name: 'Caja Grande', type: 'PRODUCT', price: 250 })
    const prodB = await createOffering(db!, bizB.id, { name: 'Producto B', type: 'PRODUCT', price: 100 })
    const contactA = await createContact(db!, bizA.id, { phone: '5215510002010', name: 'Cliente A' })
    const contactB = await createContact(db!, bizB.id, { phone: '5215510002011', name: 'Cliente B' })

    const orderOp1 = await createOrder(
      db!,
      bizA.id,
      { contactId: contactA.id, items: [{ offeringId: prodA.id, quantity: 1 }], assignedToId: op1.id },
      { role: 'OWNER', memberId: ownerA.id }
    )
    const orderOp2 = await createOrder(
      db!,
      bizA.id,
      { contactId: contactA.id, items: [{ offeringId: prodA.id, quantity: 2 }], assignedToId: op2.id },
      { role: 'OWNER', memberId: ownerA.id }
    )

    // OPERATOR 1 solo ve su pedido
    const op1List = await listOrders(db!, bizA.id, { role: 'OPERATOR', memberId: op1.id })
    expect(op1List.map((o) => o.id)).toEqual([orderOp1.id])

    // OPERATOR 1 no puede ver ni editar pedido de OPERATOR 2
    expect(
      await getOrderById(db!, bizA.id, orderOp2.id, { role: 'OPERATOR', memberId: op1.id })
    ).toBeNull()
    await expect(
      updateOrder(db!, bizA.id, orderOp2.id, { status: 'ENTREGADO' }, { role: 'OPERATOR', memberId: op1.id })
    ).rejects.toThrow(OrderError)

    // OPERATOR 1 sí puede avanzar su propio pedido, pero no cambiar comisión ni reasignar
    const moved = await updateOrder(
      db!,
      bizA.id,
      orderOp1.id,
      { status: 'EN_RUTA', notes: 'En camino' },
      { role: 'OPERATOR', memberId: op1.id }
    )
    expect(moved.status).toBe('EN_RUTA')

    await expect(
      updateOrder(db!, bizA.id, orderOp1.id, { commission: 500 }, { role: 'OPERATOR', memberId: op1.id })
    ).rejects.toThrow(/comisión/i)

    await expect(
      updateOrder(db!, bizA.id, orderOp1.id, { assignedToId: op2.id }, { role: 'OPERATOR', memberId: op1.id })
    ).rejects.toThrow(/reasignar/i)

    // Aislamiento entre negocios: Negocio B no puede crear pedido usando contacto, producto o miembro de Negocio A
    await expect(
      createOrder(
        db!,
        bizB.id,
        { contactId: contactA.id, items: [{ offeringId: prodB.id, quantity: 1 }] },
        { role: 'OWNER', memberId: ownerB.id }
      )
    ).rejects.toThrow(/contacto/i)

    await expect(
      createOrder(
        db!,
        bizB.id,
        { contactId: contactB.id, items: [{ offeringId: prodA.id, quantity: 1 }] },
        { role: 'OWNER', memberId: ownerB.id }
      )
    ).rejects.toThrow(/productos/i)

    await expect(
      createOrder(
        db!,
        bizB.id,
        { contactId: contactB.id, items: [{ offeringId: prodB.id, quantity: 1 }], assignedToId: op1.id },
        { role: 'OWNER', memberId: ownerB.id }
      )
    ).rejects.toThrow(/no pertenece/i)

    // Negocio B no ve pedidos de Negocio A
    expect(await getOrderById(db!, bizB.id, orderOp1.id, { role: 'OWNER', memberId: ownerB.id })).toBeNull()
  })
})
