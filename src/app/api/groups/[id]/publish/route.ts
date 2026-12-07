import { NextResponse } from 'next/server'
import { ZodError } from 'zod'
import { prisma } from '@/lib/prisma'
import { BusinessAccessError, requireBusiness } from '@/lib/business/context'
import {
  GroupsError,
  getGroupsDashboardData,
  markGroupAsPublished,
} from '@/lib/groups/groups'

interface RouteContext {
  params: Promise<{ id: string }>
}

export async function POST(request: Request, { params }: RouteContext) {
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

    const group = await markGroupAsPublished(prisma, ctx.business.id, id, body)
    const state = await getGroupsDashboardData(prisma, ctx.business.id)
    return NextResponse.json({ ok: true, group, state })
  } catch (err) {
    if (err instanceof BusinessAccessError || err instanceof GroupsError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status })
    }
    if (err instanceof ZodError) {
      return NextResponse.json(
        { ok: false, error: err.issues[0]?.message || 'Revisa el texto antes de registrar.' },
        { status: 400 }
      )
    }
    console.error('[POST /api/groups/[id]/publish]', err)
    return NextResponse.json(
      { ok: false, error: 'No se pudo registrar la publicación.' },
      { status: 500 }
    )
  }
}
