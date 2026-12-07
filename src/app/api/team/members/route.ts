import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { BusinessAccessError, requireBusiness } from '@/lib/business/context'
import { can } from '@/lib/business/permissions'

export async function GET() {
  try {
    const ctx = await requireBusiness()
    const members = await prisma.businessMember.findMany({
      where: { businessId: ctx.business.id },
      orderBy: { createdAt: 'asc' },
      include: {
        user: { select: { id: true, name: true, email: true, avatarUrl: true } },
      },
    })

    const canManage = can(ctx.role, 'members.manage')
    const invites = canManage
      ? await prisma.businessInvite.findMany({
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
      : []

    return NextResponse.json({
      ok: true,
      currentUserId: ctx.user.id,
      currentRole: ctx.role,
      members,
      invites,
    })
  } catch (err) {
    if (err instanceof BusinessAccessError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status })
    }
    console.error('[GET /api/team/members]', err)
    return NextResponse.json({ ok: false, error: 'Error al consultar el equipo.' }, { status: 500 })
  }
}
