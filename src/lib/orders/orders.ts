import { Prisma, type MemberRole, type OrderStatus, type PrismaClient } from '@prisma/client'
import { z } from 'zod'

export const ORDER_STATUSES = [
  'NUEVO',
  'CONFIRMADO',
  'EN_RUTA',
  'ENTREGADO',
  'PAGADO',
  'CANCELADO',
] as const satisfies readonly OrderStatus[]

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  NUEVO: 'Nuevo',
  CONFIRMADO: 'Confirmado',
  EN_RUTA: 'En ruta',
  ENTREGADO: 'Entregado',
  PAGADO: 'Pagado',
  CANCELADO: 'Cancelado',
}

export const ORDER_STATUS_TONES: Record<
  OrderStatus,
  'neutral' | 'accent' | 'success' | 'warning' | 'danger'
> = {
  NUEVO: 'accent',
  CONFIRMADO: 'warning',
  EN_RUTA: 'accent',
  ENTREGADO: 'success',
  PAGADO: 'success',
  CANCELADO: 'danger',
}

export const NEXT_ORDER_STATUS: Partial<Record<OrderStatus, { status: OrderStatus; actionLabel: string }>> = {
  NUEVO: { status: 'CONFIRMADO', actionLabel: 'Confirmar pedido' },
  CONFIRMADO: { status: 'EN_RUTA', actionLabel: 'Enviar a ruta' },
  EN_RUTA: { status: 'ENTREGADO', actionLabel: 'Marcar entregado' },
  ENTREGADO: { status: 'PAGADO', actionLabel: 'Marcar pagado' },
}

export class OrderError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message)
  }
}

export interface OrderActor {
  role: MemberRole
  memberId: string
}

const deliveryInfoSchema = z.object({
  address: z.string().trim().max(300).optional().or(z.literal('')),
  reference: z.string().trim().max(300).optional().or(z.literal('')),
  contactPhone: z.string().trim().max(40).optional().or(z.literal('')),
})

export type DeliveryInfoInput = z.infer<typeof deliveryInfoSchema>

export const createOrderInput = z.object({
  contactId: z.string().trim().min(1, 'Selecciona un contacto.'),
  items: z
    .array(
      z.object({
        offeringId: z.string().trim().min(1, 'Selecciona un producto o servicio.'),
        quantity: z.coerce
          .number()
          .int('La cantidad debe ser un número entero.')
          .min(1, 'La cantidad mínima es 1.')
          .max(10000, 'La cantidad es demasiado grande.'),
      })
    )
    .min(1, 'Agrega al menos un producto del catálogo.'),
  assignedToId: z.string().trim().min(1).nullable().optional(),
  deliveryInfo: deliveryInfoSchema.nullable().optional(),
  address: z.string().trim().max(300).optional().or(z.literal('')),
  reference: z.string().trim().max(300).optional().or(z.literal('')),
  commission: z.coerce
    .number()
    .min(0, 'La comisión no puede ser negativa.')
    .max(9_999_999.99, 'La comisión supera el límite permitido.')
    .nullable()
    .optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
})

export const updateOrderInput = z.object({
  status: z.enum(ORDER_STATUSES).optional(),
  assignedToId: z.string().trim().min(1).nullable().optional(),
  deliveryInfo: deliveryInfoSchema.nullable().optional(),
  address: z.string().trim().max(300).optional().or(z.literal('')),
  reference: z.string().trim().max(300).optional().or(z.literal('')),
  commission: z.coerce
    .number()
    .min(0, 'La comisión no puede ser negativa.')
    .max(9_999_999.99, 'La comisión supera el límite permitido.')
    .nullable()
    .optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
})

export const orderInclude = {
  contact: {
    select: {
      id: true,
      name: true,
      phone: true,
      companyName: true,
      address: true,
    },
  },
  assignedTo: {
    select: {
      id: true,
      role: true,
      user: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
    },
  },
  items: {
    orderBy: { id: 'asc' as const },
    select: {
      id: true,
      offeringId: true,
      name: true,
      unitPrice: true,
      quantity: true,
    },
  },
} satisfies Prisma.OrderInclude

export type OrderWithRelations = Prisma.OrderGetPayload<{ include: typeof orderInclude }>

export interface SerializedDeliveryInfo {
  address: string
  reference: string
  contactPhone: string
}

export interface SerializedOrderItem {
  id: string
  offeringId: string | null
  name: string
  unitPrice: number
  quantity: number
  subtotal: number
}

export interface SerializedOrder {
  id: string
  status: OrderStatus
  total: number
  commission: number | null
  notes: string | null
  deliveryInfo: SerializedDeliveryInfo
  contactId: string
  contact: {
    id: string
    name: string | null
    phone: string
    companyName: string | null
    address: string | null
  }
  assignedToId: string | null
  assignedTo: {
    id: string
    role: MemberRole
    name: string
    email: string
  } | null
  items: SerializedOrderItem[]
  createdAt: string
  updatedAt: string
}

function parseDeliveryInfo(raw: Prisma.JsonValue | null): SerializedDeliveryInfo {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { address: '', reference: '', contactPhone: '' }
  }
  const obj = raw as Record<string, unknown>
  return {
    address: typeof obj.address === 'string' ? obj.address : '',
    reference: typeof obj.reference === 'string' ? obj.reference : '',
    contactPhone: typeof obj.contactPhone === 'string' ? obj.contactPhone : '',
  }
}

function buildDeliveryInfoJson(
  deliveryInfo: DeliveryInfoInput | null | undefined,
  address: string | undefined,
  reference: string | undefined,
  fallbackAddress?: string | null
): Prisma.InputJsonValue | typeof Prisma.JsonNull | undefined {
  const hasExplicit = deliveryInfo !== undefined || address !== undefined || reference !== undefined
  if (!hasExplicit) return undefined
  if (deliveryInfo === null && address === undefined && reference === undefined) {
    return Prisma.JsonNull
  }

  const finalAddress = (address ?? deliveryInfo?.address ?? fallbackAddress ?? '').trim()
  const finalReference = (reference ?? deliveryInfo?.reference ?? '').trim()
  const finalPhone = (deliveryInfo?.contactPhone ?? '').trim()

  if (!finalAddress && !finalReference && !finalPhone) {
    return Prisma.JsonNull
  }

  return {
    ...(finalAddress ? { address: finalAddress } : {}),
    ...(finalReference ? { reference: finalReference } : {}),
    ...(finalPhone ? { contactPhone: finalPhone } : {}),
  }
}

export function serializeOrder(order: OrderWithRelations): SerializedOrder {
  return {
    id: order.id,
    status: order.status,
    total: Number(order.total),
    commission: order.commission !== null ? Number(order.commission) : null,
    notes: order.notes,
    deliveryInfo: parseDeliveryInfo(order.deliveryInfo),
    contactId: order.contactId,
    contact: order.contact,
    assignedToId: order.assignedToId,
    assignedTo: order.assignedTo
      ? {
          id: order.assignedTo.id,
          role: order.assignedTo.role,
          name: order.assignedTo.user.name || order.assignedTo.user.email,
          email: order.assignedTo.user.email,
        }
      : null,
    items: order.items.map((item) => {
      const unitPrice = Number(item.unitPrice)
      const subtotal = Math.round(unitPrice * 100 * item.quantity) / 100
      return {
        id: item.id,
        offeringId: item.offeringId,
        name: item.name,
        unitPrice,
        quantity: item.quantity,
        subtotal,
      }
    }),
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
  }
}

/** Obtiene el registro de miembro (BusinessMember) del usuario en el negocio activo. */
export async function getMemberForUser(
  db: PrismaClient,
  businessId: string,
  userId: string
): Promise<{ id: string; role: MemberRole }> {
  const member = await db.businessMember.findUnique({
    where: { businessId_userId: { businessId, userId } },
    select: { id: true, role: true },
  })
  if (!member) {
    throw new OrderError(403, 'No perteneces a este negocio.')
  }
  return member
}

export interface ListOrdersFilter {
  status?: OrderStatus
  search?: string
}

export async function listOrders(
  db: PrismaClient,
  businessId: string,
  actor: OrderActor,
  filter: ListOrdersFilter = {}
): Promise<OrderWithRelations[]> {
  const where: Prisma.OrderWhereInput = { businessId }

  if (actor.role === 'OPERATOR') {
    where.assignedToId = actor.memberId
  }

  if (filter.status) {
    where.status = filter.status
  }

  const term = filter.search?.trim()
  if (term) {
    where.OR = [
      { contact: { name: { contains: term, mode: 'insensitive' } } },
      { contact: { phone: { contains: term, mode: 'insensitive' } } },
      { contact: { companyName: { contains: term, mode: 'insensitive' } } },
      { notes: { contains: term, mode: 'insensitive' } },
      { items: { some: { name: { contains: term, mode: 'insensitive' } } } },
    ]
  }

  return db.order.findMany({
    where,
    include: orderInclude,
    orderBy: [{ createdAt: 'desc' }],
  })
}

export async function getOrderById(
  db: PrismaClient,
  businessId: string,
  orderId: string,
  actor: OrderActor
): Promise<OrderWithRelations | null> {
  const where: Prisma.OrderWhereInput = {
    id: orderId,
    businessId,
    ...(actor.role === 'OPERATOR' ? { assignedToId: actor.memberId } : {}),
  }
  return db.order.findFirst({
    where,
    include: orderInclude,
  })
}

export async function createOrder(
  db: PrismaClient,
  businessId: string,
  rawInput: unknown,
  actor: OrderActor
): Promise<OrderWithRelations> {
  if (actor.role === 'OPERATOR') {
    throw new OrderError(403, 'Tu rol solo puede ver y actualizar pedidos que tengas asignados.')
  }

  const data = createOrderInput.parse(rawInput)

  // Validar que el contacto pertenece a este negocio
  const contact = await db.contact.findFirst({
    where: { id: data.contactId, businessId },
    select: { id: true, address: true },
  })
  if (!contact) {
    throw new OrderError(404, 'El contacto seleccionado no existe en este negocio.')
  }

  // Validar que el repartidor/responsable pertenece a este negocio
  let assignedToId: string | null = null
  if (data.assignedToId) {
    const member = await db.businessMember.findFirst({
      where: { id: data.assignedToId, businessId },
      select: { id: true },
    })
    if (!member) {
      throw new OrderError(400, 'La persona asignada no pertenece a este negocio.')
    }
    assignedToId = member.id
  }

  // Consolidar cantidades por producto y buscar precios reales en el catálogo del negocio
  const qtyByOffering = new Map<string, number>()
  for (const item of data.items) {
    qtyByOffering.set(item.offeringId, (qtyByOffering.get(item.offeringId) ?? 0) + item.quantity)
  }

  const uniqueOfferingIds = [...qtyByOffering.keys()]
  const offerings = await db.offering.findMany({
    where: {
      id: { in: uniqueOfferingIds },
      businessId,
      isActive: true,
    },
    select: {
      id: true,
      name: true,
      price: true,
    },
  })

  if (offerings.length !== uniqueOfferingIds.length) {
    throw new OrderError(
      400,
      'Uno o más productos seleccionados no existen o están inactivos en el catálogo.'
    )
  }

  const offeringMap = new Map(offerings.map((o) => [o.id, o]))
  let totalCents = 0
  const itemsToCreate: Prisma.OrderItemCreateWithoutOrderInput[] = []

  for (const offeringId of uniqueOfferingIds) {
    const offering = offeringMap.get(offeringId)!
    const quantity = qtyByOffering.get(offeringId)!
    const unitCents = Math.round(Number(offering.price) * 100)
    totalCents += unitCents * quantity

    itemsToCreate.push({
      offering: { connect: { id: offering.id } },
      name: offering.name,
      unitPrice: offering.price,
      quantity,
    })
  }

  const totalDecimal = new Prisma.Decimal((totalCents / 100).toFixed(2))
  const deliveryJson = buildDeliveryInfoJson(
    data.deliveryInfo,
    data.address,
    data.reference,
    contact.address
  )

  return db.order.create({
    data: {
      businessId,
      contactId: contact.id,
      status: 'NUEVO',
      total: totalDecimal,
      assignedToId,
      commission:
        data.commission !== undefined && data.commission !== null
          ? new Prisma.Decimal(data.commission.toFixed(2))
          : null,
      notes: data.notes?.trim() ? data.notes.trim() : null,
      ...(deliveryJson !== undefined ? { deliveryInfo: deliveryJson } : {}),
      items: {
        create: itemsToCreate,
      },
    },
    include: orderInclude,
  })
}

export async function updateOrder(
  db: PrismaClient,
  businessId: string,
  orderId: string,
  rawInput: unknown,
  actor: OrderActor
): Promise<OrderWithRelations> {
  const data = updateOrderInput.parse(rawInput)

  const existing = await db.order.findFirst({
    where: { id: orderId, businessId },
    select: { id: true, assignedToId: true },
  })
  if (!existing) {
    throw new OrderError(404, 'Pedido no encontrado.')
  }

  if (actor.role === 'OPERATOR') {
    if (existing.assignedToId !== actor.memberId) {
      throw new OrderError(403, 'Solo puedes ver y actualizar los pedidos asignados a ti.')
    }
    if (data.assignedToId !== undefined && data.assignedToId !== actor.memberId) {
      throw new OrderError(403, 'No tienes permiso para reasignar este pedido.')
    }
    if (data.commission !== undefined) {
      throw new OrderError(403, 'No tienes permiso para cambiar la comisión.')
    }
  }

  const updateData: Prisma.OrderUpdateInput = {}

  if (data.status !== undefined) {
    updateData.status = data.status
  }

  if (data.assignedToId !== undefined && actor.role !== 'OPERATOR') {
    if (data.assignedToId === null) {
      updateData.assignedTo = { disconnect: true }
    } else {
      const member = await db.businessMember.findFirst({
        where: { id: data.assignedToId, businessId },
        select: { id: true },
      })
      if (!member) {
        throw new OrderError(400, 'La persona asignada no pertenece a este negocio.')
      }
      updateData.assignedTo = { connect: { id: member.id } }
    }
  }

  if (data.commission !== undefined && actor.role !== 'OPERATOR') {
    updateData.commission =
      data.commission === null ? null : new Prisma.Decimal(data.commission.toFixed(2))
  }

  if (data.notes !== undefined) {
    updateData.notes = data.notes?.trim() ? data.notes.trim() : null
  }

  const deliveryJson = buildDeliveryInfoJson(data.deliveryInfo, data.address, data.reference)
  if (deliveryJson !== undefined) {
    updateData.deliveryInfo = deliveryJson
  }

  return db.order.update({
    where: { id: existing.id },
    data: updateData,
    include: orderInclude,
  })
}
