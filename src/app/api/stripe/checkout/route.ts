import { NextRequest, NextResponse } from 'next/server'
import Stripe from 'stripe'
import { z } from 'zod'
import { createClient } from '@/utils/supabase/server'
import { getCreditPack, getSubscriptionPlan } from '@/lib/billing/plans'
import {
  attachStripeCustomerId,
  getBillingAccountForAuthUser,
} from '@/lib/billing/billing-account'

export const dynamic = 'force-dynamic'

const checkoutSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('subscription'),
    planId: z.enum(['PRO_MONTHLY', 'AGENCY_SCALE']),
    businessId: z.string().min(1).optional(),
  }),
  z.object({
    kind: z.literal('credits'),
    packId: z.enum(['PACK_50', 'PACK_200', 'PACK_600']),
    businessId: z.string().min(1).optional(),
  }),
])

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
      {
        error:
          'Stripe no está configurado en el servidor (falta STRIPE_SECRET_KEY).',
      },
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

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 })
  }

  const parsed = checkoutSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Parámetros de compra inválidos', details: parsed.error.issues },
      { status: 400 }
    )
  }

  const account = await getBillingAccountForAuthUser(
    user.id,
    parsed.data.businessId
  )
  if (!account) {
    return NextResponse.json(
      { error: 'Cuenta de facturación no encontrada' },
      { status: 404 }
    )
  }

  const stripe = new Stripe(stripeKey)
  const origin = resolveOrigin(req)
  const currency = (process.env.STRIPE_CURRENCY || 'mxn').toLowerCase()

  try {
    let customerId = account.stripeCustomerId
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: account.email,
        name: account.name || undefined,
        metadata: {
          userId: account.userId,
          businessId: account.businessId,
        },
      })
      customerId = customer.id
      await attachStripeCustomerId(account.accountId, customerId)
    }

    if (parsed.data.kind === 'subscription') {
      const plan = getSubscriptionPlan(parsed.data.planId)
      if (!plan || plan.monthlyPriceMxn <= 0) {
        return NextResponse.json({ error: 'Plan no disponible' }, { status: 400 })
      }

      const envPriceId = plan.stripePriceEnvKey
        ? process.env[plan.stripePriceEnvKey]
        : undefined

      const lineItem: Stripe.Checkout.SessionCreateParams.LineItem = envPriceId
        ? { price: envPriceId, quantity: 1 }
        : {
            price_data: {
              currency,
              unit_amount: plan.monthlyPriceMxn * 100,
              recurring: { interval: 'month' },
              product_data: {
                name: `BLITZR IA — ${plan.name}`,
                description: `${plan.monthlyCredits} créditos IA mensuales. ${plan.tagline}`,
              },
            },
            quantity: 1,
          }

      const metadata = {
        userId: account.userId,
        businessId: account.businessId,
        kind: 'subscription',
        planId: plan.id,
        credits: String(plan.monthlyCredits),
      }

      const session = await stripe.checkout.sessions.create({
        mode: 'subscription',
        customer: customerId,
        client_reference_id: account.businessId,
        line_items: [lineItem],
        allow_promotion_codes: true,
        metadata,
        subscription_data: { metadata },
        success_url: `${origin}/dashboard/billing?checkout=success&plan=${plan.id}`,
        cancel_url: `${origin}/dashboard/billing?checkout=cancelled`,
      })

      return NextResponse.json({ url: session.url, sessionId: session.id })
    }

    const pack = getCreditPack(parsed.data.packId)
    if (!pack) {
      return NextResponse.json(
        { error: 'Paquete de créditos no disponible' },
        { status: 400 }
      )
    }

    const envPriceId = process.env[pack.stripePriceEnvKey]
    const lineItem: Stripe.Checkout.SessionCreateParams.LineItem = envPriceId
      ? { price: envPriceId, quantity: 1 }
      : {
          price_data: {
            currency,
            unit_amount: pack.priceMxn * 100,
            product_data: {
              name: `BLITZR IA — ${pack.name} (${pack.credits} créditos)`,
              description: pack.description,
            },
          },
          quantity: 1,
        }

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      customer: customerId,
      client_reference_id: account.businessId,
      line_items: [lineItem],
      allow_promotion_codes: true,
      metadata: {
        userId: account.userId,
        businessId: account.businessId,
        kind: 'credits',
        packId: pack.id,
        credits: String(pack.credits),
      },
      success_url: `${origin}/dashboard/billing?checkout=success&pack=${pack.id}`,
      cancel_url: `${origin}/dashboard/billing?checkout=cancelled`,
    })

    return NextResponse.json({ url: session.url, sessionId: session.id })
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Error creando sesión de pago'
    console.error('Error en /api/stripe/checkout:', message)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
