import { NextResponse } from 'next/server'
import { ZodError } from 'zod'
import { prisma } from '@/lib/prisma'
import { BusinessAccessError, requireBusiness } from '@/lib/business/context'
import {
  ConversationError,
  conversationFilterSchema,
  listConversations,
} from '@/lib/conversations/conversations'

export async function GET(request: Request) {
  try {
    const ctx = await requireBusiness({ permission: 'contacts.view' })
    const { searchParams } = new URL(request.url)
    const rawFilter = searchParams.get('filter') ?? 'all'
    const filter = conversationFilterSchema.parse(rawFilter)
    const search = searchParams.get('search') ?? undefined

    const data = await listConversations(prisma, ctx.business.id, { filter, search })
    return NextResponse.json({
      ok: true,
      ...data,
    })
  } catch (err) {
    if (err instanceof BusinessAccessError || err instanceof ConversationError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status })
    }
    if (err instanceof ZodError) {
      return NextResponse.json(
        { ok: false, error: err.issues[0]?.message || 'Filtro no válido.' },
        { status: 400 }
      )
    }
    console.error('[GET /api/conversations]', err)
    return NextResponse.json(
      { ok: false, error: 'No se pudieron cargar las conversaciones.' },
      { status: 500 }
    )
  }
}
