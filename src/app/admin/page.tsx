import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Badge, buttonClass, EmptyState, PageHeader } from '@/components/ui'
import { getPlatformAdmin } from '@/lib/admin/session'
import { getNiche } from '@/lib/business/niches'
import { formatDate, formatMoney } from '@/lib/format'
import { prisma } from '@/lib/prisma'

export default async function AdminPage() {
  if (!(await getPlatformAdmin())) notFound()
  const now = new Date()
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
  const [businesses, month] = await Promise.all([
    prisma.business.findMany({
      orderBy: { createdAt: 'desc' },
      include: { clientAccount: true, whatsappInstance: { select: { status: true } } },
    }),
    prisma.payment.groupBy({ by: ['currency'], where: { createdAt: { gte: monthStart } }, _sum: { amount: true } }),
  ])
  const overdue = businesses.filter((b) => b.clientAccount?.nextPaymentAt && b.clientAccount.nextPaymentAt < now).length
  const income = month.length ? month.map((m) => formatMoney(m._sum.amount ?? 0, m.currency)).join(' + ') : formatMoney(0)

  return (
    <>
      <PageHeader title="Negocios" description={`${businesses.length} registrados · ${income} cobrados este mes${overdue ? ` · ${overdue} con pago vencido` : ''}`}>
        <Link href="/admin/negocios/nuevo" className={buttonClass()}>
          Registrar negocio
        </Link>
      </PageHeader>
      {businesses.length === 0 ? (
        <EmptyState title="Todavía no hay negocios" description="Registra el primero para empezar a configurarlo." />
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {businesses.map((b) => {
            const due = b.clientAccount?.nextPaymentAt
            return (
              <li key={b.id}>
                <Link href={`/admin/negocios/${b.id}`} className="grid gap-x-6 gap-y-2 py-4 hover:bg-surface sm:grid-cols-[1fr_auto_8rem] sm:items-center sm:px-3">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-white">{b.name}</span>
                    <span className="text-sm text-zinc-400">{getNiche(b.nicheKey).name}</span>
                  </span>
                  <span className="flex flex-wrap gap-2">
                    {due && <Badge tone={due < now ? 'danger' : 'neutral'}>{due < now ? 'Pago vencido' : 'Paga'} {formatDate(due, 'UTC')}</Badge>}
                    <Badge tone={b.whatsappInstance?.status === 'CONECTADO' ? 'success' : 'neutral'}>
                      {b.whatsappInstance?.status === 'CONECTADO' ? 'WhatsApp conectado' : 'Sin WhatsApp'}
                    </Badge>
                  </span>
                  <span className="text-sm tabular-nums text-zinc-300 sm:text-right">{b.creditsBalance} créditos</span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
