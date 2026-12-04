import { NextResponse } from 'next/server'
import { ZodError } from 'zod'
import { prisma } from '@/lib/prisma'
import { BusinessAccessError, requireBusiness } from '@/lib/business/context'
import { createBusinessInvite, InviteError } from '@/lib/team/invites'

export async function POST(request: Request) {
  try {
    const ctx = await requireBusiness({ permission: 'members.manage' })
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ ok: false, error: 'Cuerpo inválido.' }, { status: 400 })
    }

    const { invite, rawToken } = await createBusinessInvite(prisma, {
      businessId: ctx.business.id,
      invitedById: ctx.user.id,
      actorRole: ctx.role,
      email: String((body as Record<string, unknown>).email ?? ''),
      role: String((body as Record<string, unknown>).role ?? 'SELLER') as
        | 'OWNER'
        | 'ADMIN'
        | 'SELLER'
        | 'OPERATOR',
    })

    const origin =
      process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, '') ||
      new URL(request.url).origin
    const inviteUrl = `${origin}/invite/${rawToken}`

    return NextResponse.json(
      {
        ok: true,
        invite: {
          ...invite,
          expiresAt: invite.expiresAt.toISOString(),
          createdAt: invite.createdAt.toISOString(),
        },
        inviteUrl,
      },
      { status: 201 }
    )
  } catch (err) {
    if (err instanceof BusinessAccessError || err instanceof InviteError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status })
    }
    if (err instanceof ZodError) {
      return NextResponse.json(
        { ok: false, error: err.issues[0]?.message || 'Datos de invitación inválidos.' },
        { status: 400 }
      )
    }
    console.error('[POST /api/team/invites]', err)
    return NextResponse.json({ ok: false, error: 'No se pudo crear la invitación.' }, { status: 500 })
  }
}
