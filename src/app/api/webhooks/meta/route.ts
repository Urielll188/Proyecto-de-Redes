import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { generateSalesReply } from '@/lib/ai/sales-agent'
import { MetaGraphClient } from '@/lib/meta/graph-client'
import { handleMetaInboundEvent } from '@/lib/meta/inbound'
import { parseMetaWebhookPayload } from '@/lib/meta/parse'
import { verifyMetaSignature, verifyMetaWebhookChallenge } from '@/lib/meta/signature'

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const check = verifyMetaWebhookChallenge({
    mode: searchParams.get('hub.mode'),
    verifyToken: searchParams.get('hub.verify_token'),
    challenge: searchParams.get('hub.challenge'),
  })

  if (!check.ok) {
    return NextResponse.json({ ok: false, error: check.error }, { status: check.status })
  }

  return new Response(check.challenge, {
    status: 200,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  })
}

export async function POST(request: Request) {
  const rawBody = await request.text()

  if (!process.env.META_APP_SECRET) {
    return NextResponse.json(
      { ok: false, error: 'Falta configurar META_APP_SECRET en el servidor.' },
      { status: 503 }
    )
  }

  const signature = request.headers.get('x-hub-signature-256')
  if (!verifyMetaSignature(rawBody, signature)) {
    return NextResponse.json(
      { ok: false, error: 'Firma de webhook de Meta inválida.' },
      { status: 401 }
    )
  }

  let payload: unknown
  try {
    payload = JSON.parse(rawBody)
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 })
  }

  const events = parseMetaWebhookPayload(payload)
  const graph = new MetaGraphClient()
  const results = []

  for (const ev of events) {
    try {
      const outcome = await handleMetaInboundEvent(
        { db: prisma, graph, generate: generateSalesReply },
        ev
      )
      results.push({ kind: ev.kind, channel: ev.channel, outcome })
    } catch (err) {
      console.error('[POST /api/webhooks/meta] Error procesando evento:', err)
      results.push({ kind: ev.kind, channel: ev.channel, outcome: 'error' })
    }
  }

  return NextResponse.json({ ok: true, processed: results.length, results })
}
