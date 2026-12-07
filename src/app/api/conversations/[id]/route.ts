import { NextResponse } from 'next/server'
import { ZodError } from 'zod'
import { prisma } from '@/lib/prisma'
import { BusinessAccessError, requireBusiness } from '@/lib/business/context'
import {
  ConversationError,
  getConversationDetail,
  setConversationAiEnabled,
} from '@/lib/conversations/conversations'

interface RouteContext {
  params: Promise<{ id: string }>
}

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const ctx = await requireBusiness({ permission: 'contacts.view' })
    const { id } = await params

    const detail = await getConversationDetail(prisma, ctx.business.id, id)
    if (!detail) {
      return NextResponse.json(
        { ok: false, error: 'No se encontró la conversación.' },
        { status: 404 }
      )
    }

    return NextResponse.json({
      ok: true,
      ...detail,
    })
  } catch (err) {
    if (err instanceof BusinessAccessError || err instanceof ConversationError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status })
    }
    console.error('[GET /api/conversations/[id]]', err)
    return NextResponse.json(
      { ok: false, error: 'No se pudo cargar la conversación.' },
      { status: 500 }
    )
  }
}

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const ctx = await requireBusiness({ permission: 'contacts.edit' })
    const { id } = await params

    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { ok: false, error: 'Los datos enviados no son válidos.' },
        { status: 400 }
      )
    }

    const conversation = await setConversationAiEnabled(prisma, ctx.business.id, id, body)
    return NextResponse.json({ ok: true, conversation })
  } catch (err) {
    if (err instanceof BusinessAccessError || err instanceof ConversationError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status })
    }
    if (err instanceof ZodError) {
      return NextResponse.json(
        { ok: false, error: err.issues[0]?.message || 'Revisa los datos enviados.' },
        { status: 400 }
      )
    }
    console.error('[PATCH /api/conversations/[id]]', err)
    return NextResponse.json(
      { ok: false, error: 'No se pudo actualizar el modo de atención.' },
      { status: 500 }
    )
  }
}
