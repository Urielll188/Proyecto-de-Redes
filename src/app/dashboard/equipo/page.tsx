import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { getBusinessContext } from '@/lib/business/context'
import { can } from '@/lib/business/permissions'
import { TeamClient } from '@/components/dashboard/team/TeamClient'

export const dynamic = 'force-dynamic'

export default async function TeamPage() {
  const ctx = await getBusinessContext()
  if (!ctx) redirect('/onboarding')

  const canManage = can(ctx.role, 'members.manage')

  const [members, invites] = await Promise.all([
    prisma.businessMember.findMany({
      where: { businessId: ctx.business.id },
      orderBy: { createdAt: 'asc' },
      include: {
        user: { select: { id: true, name: true, email: true, avatarUrl: true } },
      },
    }),
    canManage
      ? prisma.businessInvite.findMany({
          where: {
            businessId: ctx.business.id,
            acceptedAt: null,
            expiresAt: { gt: new Date() },
          },
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            email: true,
            role: true,
            expiresAt: true,
            createdAt: true,
            invitedBy: { select: { name: true, email: true } },
          },
        })
      : Promise.resolve([]),
  ])

  return (
    <TeamClient
      businessName={ctx.business.name}
      currentUserId={ctx.user.id}
      currentRole={ctx.role}
      canManage={canManage}
      initialMembers={members.map((m) => ({
        id: m.id,
        userId: m.userId,
        role: m.role,
        createdAt: m.createdAt.toISOString(),
        user: m.user,
      }))}
      initialInvites={invites.map((i) => ({
        id: i.id,
        email: i.email,
        role: i.role,
        expiresAt: i.expiresAt.toISOString(),
        createdAt: i.createdAt.toISOString(),
        invitedBy: i.invitedBy,
      }))}
    />
  )
}
