import { NextResponse } from 'next/server'
import type { OrderStatus } from '@prisma/client'
import { ZodError } from 'zod'
import { prisma } from '@/lib/prisma'
import { BusinessAccessError, requireBusiness } from '@/lib/business/context'
import {
  ORDER_STATUSES,
  OrderError,
  createOrder,
  getMemberForUser,
  listOrders,
  serializeOrder,
} from '@/lib/orders/orders'

export async function GET(request: Request) {
  try {
    const ctx = await requireBusiness({ permission: 'orders.view', module: 'pedidos' })
    const member = await getMemberForUser(prisma, ctx.business.id, ctx.user.id)

    const { searchParams } = new URL(request.url)
    const rawStatus = searchParams.get('status')
    const search = searchParams.get('search') || undefined
    const status =
      rawStatus && (ORDER_STATUSES as readonly string[]).includes(rawStatus)
        ? (rawStatus as OrderStatus)
        : undefined

    const orders = await listOrders(
      prisma,
      ctx.business.id,
      { role: ctx.role, memberId: member.id },
      { status, search }
    )

    return NextResponse.json({
      ok: true,
      orders: orders.map(serializeOrder),
    })
  } catch (err) {
    if (err instanceof BusinessAccessError || err instanceof OrderError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status })
    }
    console.error('[GET /api/orders]', err)
    return NextResponse.json({ ok: false, error: 'No se pudieron cargar los pedidos.' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireBusiness({ permission: 'orders.edit', module: 'pedidos' })
    const member = await getMemberForUser(prisma, ctx.business.id, ctx.user.id)

    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ ok: false, error: 'Los datos del pedido no son válidos.' }, { status: 400 })
    }

    const order = await createOrder(prisma, ctx.business.id, body, {
      role: ctx.role,
      memberId: member.id,
    })

    return NextResponse.json({ ok: true, order: serializeOrder(order) }, { status: 201 })
  } catch (err) {
    if (err instanceof BusinessAccessError || err instanceof OrderError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status })
    }
    if (err instanceof ZodError) {
      return NextResponse.json(
        { ok: false, error: err.issues[0]?.message || 'Revisa los datos del pedido.' },
        { status: 400 }
      )
    }
    console.error('[POST /api/orders]', err)
    return NextResponse.json({ ok: false, error: 'No se pudo crear el pedido.' }, { status: 500 })
  }
}
