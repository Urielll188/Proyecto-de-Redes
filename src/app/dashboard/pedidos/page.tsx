import Link from 'next/link'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { BusinessAccessError, requireBusiness } from '@/lib/business/context'
import { can } from '@/lib/business/permissions'
import { EmptyState, PageHeader, buttonClass } from '@/components/ui'
import {
  getMemberForUser,
  listOrders,
  serializeOrder,
} from '@/lib/orders/orders'
import { OrdersClient } from '@/components/dashboard/orders/OrdersClient'

export const dynamic = 'force-dynamic'

export default async function PedidosPage() {
  let ctx
  try {
    ctx = await requireBusiness({ permission: 'orders.view', module: 'pedidos' })
  } catch (err) {
    if (err instanceof BusinessAccessError) {
      if (err.code === 'NO_SESSION' || err.code === 'NO_BUSINESS') {
        redirect('/onboarding')
      }
      return (
        <div className="mx-auto max-w-4xl">
          <PageHeader
            title="Pedidos"
            description="Lleva el control de entregas, cobros y comisiones de tu negocio."
          />
          <EmptyState
            title={
              err.code === 'MODULE_DISABLED'
                ? 'Este módulo no está activo'
                : 'No tienes permiso para ver pedidos'
            }
            description={
              err.code === 'MODULE_DISABLED'
                ? 'Activa el módulo de Pedidos y entregas en la configuración de tu negocio para empezar a registrar ventas.'
                : 'Pide al dueño o administrador del negocio que revise tu rol de acceso.'
            }
          >
            {err.code === 'MODULE_DISABLED' && (
              <Link href="/dashboard/negocio" className={buttonClass('primary')}>
                Ir a configuración del negocio
              </Link>
            )}
          </EmptyState>
        </div>
      )
    }
    throw err
  }

  const member = await getMemberForUser(prisma, ctx.business.id, ctx.user.id)
  const isOperator = ctx.role === 'OPERATOR'

  const [orders, members, contacts, offerings] = await Promise.all([
    listOrders(prisma, ctx.business.id, { role: ctx.role, memberId: member.id }),
    prisma.businessMember.findMany({
      where: { businessId: ctx.business.id },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        role: true,
        user: {
          select: {
            name: true,
            email: true,
          },
        },
      },
    }),
    isOperator
      ? Promise.resolve([])
      : prisma.contact.findMany({
          where: { businessId: ctx.business.id },
          orderBy: [{ name: 'asc' }, { createdAt: 'desc' }],
          take: 300,
          select: {
            id: true,
            name: true,
            phone: true,
            companyName: true,
            address: true,
          },
        }),
    isOperator
      ? Promise.resolve([])
      : prisma.offering.findMany({
          where: { businessId: ctx.business.id, isActive: true },
          orderBy: [{ name: 'asc' }],
          select: {
            id: true,
            name: true,
            price: true,
            type: true,
          },
        }),
  ])

  return (
    <OrdersClient
      currency={ctx.business.currency}
      timezone={ctx.business.timezone}
      role={ctx.role}
      canCreate={!isOperator && can(ctx.role, 'orders.edit')}
      canEdit={can(ctx.role, 'orders.edit')}
      initialOrders={orders.map(serializeOrder)}
      members={members.map((m) => ({
        id: m.id,
        role: m.role,
        name: m.user.name || m.user.email,
      }))}
      contacts={contacts}
      offerings={offerings.map((o) => ({
        id: o.id,
        name: o.name,
        price: Number(o.price),
        type: o.type,
      }))}
    />
  )
}
