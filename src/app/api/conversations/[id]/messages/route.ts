import { NextResponse } from 'next/server'
import { ZodError } from 'zod'
import { prisma } from '@/lib/prisma'
import { BusinessAccessError, requireBusiness } from '@/lib/business/context'
import { ConversationError, sendHumanMessage } from '@/lib/conversations/conversations'

interface RouteContext {
  params: Promise<{ id: string }>
}

export async function POST(request: Request, { params }: RouteContext) {
  try {
    const ctx = await requireBusiness({ permission: 'contacts.edit' })
    const { id } = await params

    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { ok: false, error: 'Los datos del mensaje no son válidos.' },
        { status: 400 }
      )
    }

    const result = await sendHumanMessage(prisma, ctx.business.id, id, body)
    return NextResponse.json({ ok: true, ...result }, { status: 201 })
  } catch (err) {
    if (err instanceof BusinessAccessError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status })
    }
    if (err instanceof ConversationError) {
      return NextResponse.json(
        { ok: false, error: err.message, code: err.code },
        { status: err.status }
      )
    }
    if (err instanceof ZodError) {
      return NextResponse.json(
        { ok: false, error: err.issues[0]?.message || 'Revisa el mensaje antes de enviarlo.' },
        { status: 400 }
      )
    }
    console.error('[POST /api/conversations/[id]/messages]', err)
    return NextResponse.json(
      { ok: false, error: 'No se pudo enviar el mensaje.' },
      { status: 500 }
    )
  }
}
