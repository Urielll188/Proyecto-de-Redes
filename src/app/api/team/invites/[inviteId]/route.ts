import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { BusinessAccessError, requireBusiness } from '@/lib/business/context'

interface RouteContext {
  params: Promise<{ inviteId: string }>
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  try {
    const ctx = await requireBusiness({ permission: 'members.manage' })
    const { inviteId } = await params

    const deleted = await prisma.businessInvite.deleteMany({
      where: {
        id: inviteId,
        businessId: ctx.business.id,
        acceptedAt: null,
      },
    })

    if (deleted.count === 0) {
      return NextResponse.json({ ok: false, error: 'Invitación no encontrada.' }, { status: 404 })
    }

    return NextResponse.json({ ok: true })
  } catch (err) {
    if (err instanceof BusinessAccessError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status })
    }
    console.error('[DELETE /api/team/invites/[inviteId]]', err)
    return NextResponse.json({ ok: false, error: 'No se pudo revocar la invitación.' }, { status: 500 })
  }
}
