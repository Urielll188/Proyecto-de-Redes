import { after, NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { generateSalesReply } from '@/lib/ai/sales-agent'
import { parseEvolutionEvent } from '@/lib/whatsapp/parse'
import { handleConnectionEvent, handleInboundMessage } from '@/lib/whatsapp/inbound'
import { sendFromBusiness } from '@/lib/whatsapp/instance-service'
import { isValidWebhookToken } from '@/lib/whatsapp/webhook-token'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

/**
 * Webhook de Evolution API para un negocio. Responde de inmediato y procesa después
 * (la IA puede tardar unos segundos y Evolution no debe esperar).
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ businessId: string; token: string }> }) {
  const { businessId, token } = await ctx.params
  if (!isValidWebhookToken(businessId, token)) {
    return NextResponse.json({ ok: false }, { status: 401 })
  }

  let payload: unknown
  try {
    payload = await req.json()
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido' }, { status: 400 })
  }

  const event = parseEvolutionEvent(payload)
  if (event.type === 'ignored') return NextResponse.json({ ok: true, ignored: event.reason })

  after(async () => {
    try {
      if (event.type === 'message') {
        await handleInboundMessage(
          {
            db: prisma,
            send: (to, text) => sendFromBusiness(prisma, businessId, to, text),
            generate: generateSalesReply,
          },
          businessId,
          event
        )
      } else {
        await handleConnectionEvent(prisma, businessId, event)
      }
    } catch (err) {
      console.error('[whatsapp-webhook]', businessId, event.type, err instanceof Error ? err.message : err)
    }
  })

  return NextResponse.json({ ok: true })
}
