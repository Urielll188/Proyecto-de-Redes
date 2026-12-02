import { NextRequest, NextResponse } from 'next/server'
import Stripe from 'stripe'
import { createClient } from '@/utils/supabase/server'
import { getBillingAccountForAuthUser } from '@/lib/billing/billing-account'

export const dynamic = 'force-dynamic'

function resolveOrigin(req: NextRequest): string {
  if (process.env.NEXT_PUBLIC_APP_URL) {
    return process.env.NEXT_PUBLIC_APP_URL.replace(/\/+$/, '')
  }
  const forwardedHost = req.headers.get('x-forwarded-host')
  const forwardedProto = req.headers.get('x-forwarded-proto') || 'https'
  if (forwardedHost) {
    return `${forwardedProto}://${forwardedHost}`
  }
  return req.nextUrl.origin
}

export async function POST(req: NextRequest) {
  const stripeKey = process.env.STRIPE_SECRET_KEY
  if (!stripeKey) {
    return NextResponse.json(
      { error: 'Stripe no está configurado en el servidor.' },
      { status: 503 }
    )
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  }

  const account = await getBillingAccountForAuthUser(user.id)

  if (!account?.stripeCustomerId) {
    return NextResponse.json(
      {
        error:
          'Aún no tienes una suscripción o historial de facturación en Stripe.',
      },
      { status: 400 }
    )
  }

  try {
    const stripe = new Stripe(stripeKey)
    const origin = resolveOrigin(req)

    const portalSession = await stripe.billingPortal.sessions.create({
      customer: account.stripeCustomerId,
      return_url: `${origin}/dashboard/billing`,
    })

    return NextResponse.json({ url: portalSession.url })
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Error abriendo portal de facturación'
    console.error('Error en /api/stripe/portal:', message)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
