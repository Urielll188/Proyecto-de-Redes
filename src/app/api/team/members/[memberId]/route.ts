import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { BusinessAccessError, requireBusiness } from '@/lib/business/context'
import { checkCanModifyMember, updateMemberRoleInput } from '@/lib/team/invites'

interface RouteContext {
  params: Promise<{ memberId: string }>
}

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const ctx = await requireBusiness({ permission: 'members.manage' })
    const { memberId } = await params
    const body = await request.json().catch(() => null)
    const parsed = updateMemberRoleInput.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: parsed.error.issues[0]?.message || 'Rol inválido.' },
        { status: 400 }
      )
    }

    const members = await prisma.businessMember.findMany({
      where: { businessId: ctx.business.id },
      select: { id: true, userId: true, role: true },
    })

    const target = members.find((m) => m.id === memberId)
    if (!target) {
      return NextResponse.json({ ok: false, error: 'Miembro no encontrado.' }, { status: 404 })
    }

    const guard = checkCanModifyMember({
      members,
      actorRole: ctx.role,
      actorUserId: ctx.user.id,
      target,
      nextRole: parsed.data.role,
    })
    if (!guard.ok) {
      return NextResponse.json({ ok: false, error: guard.reason }, { status: 403 })
    }

    const updated = await prisma.businessMember.update({
      where: { id: target.id },
      data: { role: parsed.data.role },
      include: {
        user: { select: { id: true, name: true, email: true, avatarUrl: true } },
      },
    })

    return NextResponse.json({ ok: true, member: updated })
  } catch (err) {
    if (err instanceof BusinessAccessError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status })
    }
    console.error('[PATCH /api/team/members/[memberId]]', err)
    return NextResponse.json({ ok: false, error: 'No se pudo actualizar el rol.' }, { status: 500 })
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  try {
    const ctx = await requireBusiness({ permission: 'members.manage' })
    const { memberId } = await params

    const members = await prisma.businessMember.findMany({
      where: { businessId: ctx.business.id },
      select: { id: true, userId: true, role: true },
    })

    const target = members.find((m) => m.id === memberId)
    if (!target) {
      return NextResponse.json({ ok: false, error: 'Miembro no encontrado.' }, { status: 404 })
    }

    const guard = checkCanModifyMember({
      members,
      actorRole: ctx.role,
      actorUserId: ctx.user.id,
      target,
    })
    if (!guard.ok) {
      return NextResponse.json({ ok: false, error: guard.reason }, { status: 403 })
    }

    await prisma.businessMember.delete({ where: { id: target.id } })
    return NextResponse.json({ ok: true })
  } catch (err) {
    if (err instanceof BusinessAccessError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status })
    }
    console.error('[DELETE /api/team/members/[memberId]]', err)
    return NextResponse.json({ ok: false, error: 'No se pudo eliminar al miembro.' }, { status: 500 })
  }
}
