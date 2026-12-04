import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { createClient } from '@/utils/supabase/server'
import { ACTIVE_BUSINESS_COOKIE } from '@/lib/business/context'
import { acceptBusinessInvite, InviteError } from '@/lib/team/invites'

export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const {
      data: { user: authUser },
    } = await supabase.auth.getUser()

    if (!authUser || !authUser.email) {
      return NextResponse.json(
        { ok: false, error: 'Inicia sesión para aceptar la invitación.' },
        { status: 401 }
      )
    }

    const body = await request.json().catch(() => null)
    const token = typeof body?.token === 'string' ? body.token.trim() : ''
    if (!token) {
      return NextResponse.json({ ok: false, error: 'Token de invitación requerido.' }, { status: 400 })
    }

    const normalizedEmail = authUser.email.toLowerCase()
    const name =
      (typeof authUser.user_metadata?.full_name === 'string' && authUser.user_metadata.full_name) ||
      normalizedEmail.split('@')[0]
    const avatarUrl =
      typeof authUser.user_metadata?.avatar_url === 'string' ? authUser.user_metadata.avatar_url : null

    let dbUser = await prisma.user.findUnique({ where: { supabaseAuthId: authUser.id } })
    if (!dbUser) {
      dbUser = await prisma.user.upsert({
        where: { email: normalizedEmail },
        update: { supabaseAuthId: authUser.id, name, avatarUrl },
        create: {
          email: normalizedEmail,
          supabaseAuthId: authUser.id,
          name,
          avatarUrl,
        },
      })
    }

    const result = await acceptBusinessInvite(prisma, {
      rawToken: token,
      userId: dbUser.id,
      userEmail: dbUser.email,
    })

    const store = await cookies()
    store.set(ACTIVE_BUSINESS_COOKIE, result.businessId, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
    })

    return NextResponse.json({ ok: true, ...result })
  } catch (err) {
    if (err instanceof InviteError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status })
    }
    console.error('[POST /api/invites/accept]', err)
    return NextResponse.json(
      { ok: false, error: 'No se pudo aceptar la invitación.' },
      { status: 500 }
    )
  }
}
