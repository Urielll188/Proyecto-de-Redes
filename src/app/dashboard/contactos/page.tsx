import Link from 'next/link'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { getBusinessContext } from '@/lib/business/context'
import { can } from '@/lib/business/permissions'
import { listContacts } from '@/lib/crm/contacts'
import { ContactsClient } from '@/components/dashboard/crm/ContactsClient'

export const dynamic = 'force-dynamic'

export default async function ContactsPage() {
  const ctx = await getBusinessContext()
  if (!ctx) redirect('/onboarding')

  if (!can(ctx.role, 'contacts.view')) {
    return (
      <div className="mx-auto max-w-xl space-y-4 rounded-[28px] border border-line bg-surface/90 p-8 text-center">
        <h1 className="font-display text-2xl font-extrabold text-foreground">Sin acceso al CRM</h1>
        <p className="text-sm text-muted">
          Tu rol actual en <span className="font-semibold text-foreground">{ctx.business.name}</span> no
          incluye acceso al directorio de contactos.
        </p>
        <Link
          href="/dashboard"
          className="bz-press inline-flex min-h-11 items-center rounded-full border border-line bg-raised px-5 text-sm font-bold text-foreground"
        >
          Volver al inicio
        </Link>
      </div>
    )
  }

  const [contacts, members] = await Promise.all([
    listContacts(prisma, ctx.business.id),
    prisma.businessMember.findMany({
      where: { businessId: ctx.business.id },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        user: { select: { name: true, email: true } },
      },
    }),
  ])

  return (
    <ContactsClient
      businessName={ctx.business.name}
      canEdit={can(ctx.role, 'contacts.edit')}
      members={members.map((m) => ({
        id: m.id,
        label: m.user.name || m.user.email,
      }))}
      initialContacts={contacts.map((c) => {
        const latestConv = c.conversations[0]
        const latestMsg = latestConv?.messages[0]
        return {
          id: c.id,
          phone: c.phone,
          name: c.name,
          companyName: c.companyName,
          address: c.address,
          area: c.area,
          source: c.source,
          stage: c.stage,
          tags: c.tags,
          notes: c.notes,
          optedOut: c.optedOut,
          optedOutAt: c.optedOutAt ? c.optedOutAt.toISOString() : null,
          lastInboundAt: c.lastInboundAt ? c.lastInboundAt.toISOString() : null,
          lastOutboundAt: c.lastOutboundAt ? c.lastOutboundAt.toISOString() : null,
          assignedToId: c.assignedToId,
          assignedTo: c.assignedTo,
          aiEnabled: latestConv?.aiEnabled ?? null,
          lastMessage: latestMsg
            ? {
                direction: latestMsg.direction,
                author: latestMsg.author,
                body: latestMsg.body,
                createdAt: latestMsg.createdAt.toISOString(),
              }
            : null,
          _count: c._count,
          updatedAt: c.updatedAt.toISOString(),
        }
      })}
    />
  )
}
