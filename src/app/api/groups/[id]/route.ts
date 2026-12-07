import { NextResponse } from 'next/server'
import { ZodError } from 'zod'
import { prisma } from '@/lib/prisma'
import { BusinessAccessError, requireBusiness } from '@/lib/business/context'
import {
  GroupsError,
  deleteFacebookGroup,
  getGroupsDashboardData,
  updateFacebookGroup,
} from '@/lib/groups/groups'

interface RouteContext {
  params: Promise<{ id: string }>
}

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const ctx = await requireBusiness({ permission: 'marketing.publish', module: 'marketing' })
    const { id } = await params
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { ok: false, error: 'Los datos enviados no son válidos.' },
        { status: 400 }
      )
    }

    const group = await updateFacebookGroup(prisma, ctx.business.id, id, body)
    const state = await getGroupsDashboardData(prisma, ctx.business.id)
    return NextResponse.json({ ok: true, group, state })
  } catch (err) {
    if (err instanceof BusinessAccessError || err instanceof GroupsError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status })
    }
    if (err instanceof ZodError) {
      return NextResponse.json(
        { ok: false, error: err.issues[0]?.message || 'Revisa los datos del grupo.' },
        { status: 400 }
      )
    }
    console.error('[PATCH /api/groups/[id]]', err)
    return NextResponse.json(
      { ok: false, error: 'No se pudo actualizar el grupo.' },
      { status: 500 }
    )
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  try {
    const ctx = await requireBusiness({ permission: 'marketing.publish', module: 'marketing' })
    const { id } = await params
    await deleteFacebookGroup(prisma, ctx.business.id, id)
    const state = await getGroupsDashboardData(prisma, ctx.business.id)
    return NextResponse.json({ ok: true, state })
  } catch (err) {
    if (err instanceof BusinessAccessError || err instanceof GroupsError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status })
    }
    console.error('[DELETE /api/groups/[id]]', err)
    return NextResponse.json(
      { ok: false, error: 'No se pudo eliminar el grupo.' },
      { status: 500 }
    )
  }
}
