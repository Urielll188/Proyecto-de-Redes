import { NextResponse } from 'next/server'
import { ZodError } from 'zod'
import { prisma } from '@/lib/prisma'
import { BusinessAccessError, requireBusiness } from '@/lib/business/context'
import {
  OrderError,
  getMemberForUser,
  getOrderById,
  serializeOrder,
  updateOrder,
} from '@/lib/orders/orders'

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireBusiness({ permission: 'orders.view', module: 'pedidos' })
    const member = await getMemberForUser(prisma, ctx.business.id, ctx.user.id)
    const { id } = await context.params

    const order = await getOrderById(prisma, ctx.business.id, id, {
      role: ctx.role,
      memberId: member.id,
    })
    if (!order) {
      return NextResponse.json({ ok: false, error: 'Pedido no encontrado.' }, { status: 404 })
    }

    return NextResponse.json({ ok: true, order: serializeOrder(order) })
  } catch (err) {
    if (err instanceof BusinessAccessError || err instanceof OrderError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status })
    }
    console.error('[GET /api/orders/[id]]', err)
    return NextResponse.json({ ok: false, error: 'No se pudo consultar el pedido.' }, { status: 500 })
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireBusiness({ permission: 'orders.edit', module: 'pedidos' })
    const member = await getMemberForUser(prisma, ctx.business.id, ctx.user.id)
    const { id } = await context.params

    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ ok: false, error: 'Los datos enviados no son válidos.' }, { status: 400 })
    }

    const order = await updateOrder(prisma, ctx.business.id, id, body, {
      role: ctx.role,
      memberId: member.id,
    })

    return NextResponse.json({ ok: true, order: serializeOrder(order) })
  } catch (err) {
    if (err instanceof BusinessAccessError || err instanceof OrderError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status })
    }
    if (err instanceof ZodError) {
      return NextResponse.json(
        { ok: false, error: err.issues[0]?.message || 'Revisa los cambios del pedido.' },
        { status: 400 }
      )
    }
    console.error('[PATCH /api/orders/[id]]', err)
    return NextResponse.json({ ok: false, error: 'No se pudo actualizar el pedido.' }, { status: 500 })
  }
}
