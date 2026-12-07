import { NextResponse } from 'next/server'
import { ZodError } from 'zod'
import { prisma } from '@/lib/prisma'
import { BusinessAccessError, requireBusiness } from '@/lib/business/context'
import {
  GroupsError,
  addFacebookGroup,
  getGroupsDashboardData,
} from '@/lib/groups/groups'

export async function GET() {
  try {
    const ctx = await requireBusiness({ permission: 'marketing.publish', module: 'marketing' })
    const data = await getGroupsDashboardData(prisma, ctx.business.id)
    return NextResponse.json({ ok: true, ...data })
  } catch (err) {
    if (err instanceof BusinessAccessError || err instanceof GroupsError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status })
    }
    console.error('[GET /api/groups]', err)
    return NextResponse.json(
      { ok: false, error: 'No se pudieron cargar los grupos.' },
      { status: 500 }
    )
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireBusiness({ permission: 'marketing.publish', module: 'marketing' })
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { ok: false, error: 'Los datos del grupo no son válidos.' },
        { status: 400 }
      )
    }

    const group = await addFacebookGroup(prisma, ctx.business.id, body)
    const state = await getGroupsDashboardData(prisma, ctx.business.id)
    return NextResponse.json({ ok: true, group, state }, { status: 201 })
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
    console.error('[POST /api/groups]', err)
    return NextResponse.json(
      { ok: false, error: 'No se pudo guardar el grupo.' },
      { status: 500 }
    )
  }
}
