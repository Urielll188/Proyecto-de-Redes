import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import Stripe from 'stripe'
import { PlanType } from '@prisma/client'
import {
  applyCheckoutFulfillment,
  applySubscriptionRenewal,
  downgradeCancelledSubscription,
} from '@/lib/billing/billing-account'

export const dynamic = 'force-dynamic'

function parsePlanType(value?: string): PlanType | null {
  if (
    value === 'PRO_MONTHLY' ||
    value === 'AGENCY_SCALE' ||
    value === 'PAY_AS_YOU_GO' ||
    value === 'FREE_TIER'
  ) {
    return value
  }
  return null
}

export async function POST(req: Request) {
  const stripeKey = process.env.STRIPE_SECRET_KEY
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET

  if (!stripeKey || !webhookSecret) {
    console.error('Faltan STRIPE_SECRET_KEY o STRIPE_WEBHOOK_SECRET en el entorno')
    return new NextResponse('Stripe webhook not configured', { status: 503 })
  }

  const stripe = new Stripe(stripeKey)
  const body = await req.text()
  const headerPayload = await headers()
  const signature = headerPayload.get('stripe-signature')

  if (!signature) {
    return new NextResponse('Missing stripe-signature header', { status: 400 })
  }

  let event: Stripe.Event

  try {
    event = stripe.webhooks.constructEvent(body, signature, webhookSecret)
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Invalid signature'
    console.error('⚠️ Error verificando firma del webhook:', message)
    return new NextResponse(`Webhook Error: ${message}`, { status: 400 })
  }

  try {
    if (event.type === 'checkout.session.completed') {
      const session = event.data.object as Stripe.Checkout.Session
      const accountId = session.metadata?.userId || session.client_reference_id || undefined
      const businessId = session.metadata?.businessId || session.client_reference_id || undefined
      const kind =
        session.metadata?.kind === 'subscription' || session.mode === 'subscription'
          ? 'subscription'
          : 'credits'
      const planId = parsePlanType(session.metadata?.planId)
      const creditsToActivate = parseInt(session.metadata?.credits || '0', 10)
      const stripeCustomerId =
        typeof session.customer === 'string' ? session.customer : undefined

      if (!accountId || creditsToActivate <= 0) {
        console.error('Faltan metadatos críticos en la sesión de Stripe', session.id)
        return new NextResponse('Invalid Metadata', { status: 400 })
      }

      await applyCheckoutFulfillment({
        accountId,
        businessId,
        credits: creditsToActivate,
        kind,
        planId,
        stripeCustomerId,
        idempotencyMarker: `[stripe:${session.id}]`,
      })
    } else if (event.type === 'invoice.paid') {
      const invoice = event.data.object as Stripe.Invoice
      // La primera factura ya se acredita en checkout.session.completed
      if (invoice.billing_reason !== 'subscription_cycle') {
        return new NextResponse('Webhook recibido', { status: 200 })
      }

      const customerId =
        typeof invoice.customer === 'string' ? invoice.customer : undefined
      if (customerId) {
        await applySubscriptionRenewal({
          stripeCustomerId: customerId,
          idempotencyMarker: `[stripe:${invoice.id}]`,
        })
      }
    } else if (event.type === 'customer.subscription.deleted') {
      const subscription = event.data.object as Stripe.Subscription
      const customerId =
        typeof subscription.customer === 'string' ? subscription.customer : undefined

      if (customerId) {
        await downgradeCancelledSubscription(customerId)
      }
    }
  } catch (dbError) {
    console.error('Error procesando webhook de Stripe:', dbError)
    return new NextResponse('Database Error', { status: 500 })
  }

  return new NextResponse('Webhook recibido', { status: 200 })
}
