import { NextResponse } from 'next/server'
import { ZodError } from 'zod'
import { prisma } from '@/lib/prisma'
import { BusinessAccessError, requireBusiness } from '@/lib/business/context'
import { refundCredits, type Charge } from '@/lib/billing/ai-credits'
import { chargeActiveBusiness } from '@/lib/billing/with-credits'
import {
  ProductAssistantError,
  analyzeProductPhotos,
} from '@/lib/product-assistant/product-assistant'

export async function POST(request: Request) {
  try {
    const ctx = await requireBusiness({ permission: 'catalog.edit' })
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { ok: false, error: 'Los datos enviados no son válidos.' },
        { status: 400 }
      )
    }

    let activeCharge: Charge | null = null

    const result = await analyzeProductPhotos(prisma, ctx.business.id, body, {
      charge: async (cost) => {
        const charged = await chargeActiveBusiness(
          cost,
          `Asistente de producto · análisis de ${cost} foto${cost === 1 ? '' : 's'}`
        )
        if (!charged.charge) {
          return { ok: false, error: charged.error, status: charged.status }
        }
        activeCharge = charged.charge
        return { ok: true }
      },
      refund: async () => {
        if (activeCharge) await refundCredits(prisma, activeCharge)
      },
    })

    return NextResponse.json({ ok: true, ...result })
  } catch (err) {
    if (err instanceof BusinessAccessError || err instanceof ProductAssistantError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status })
    }
    if (err instanceof ZodError) {
      return NextResponse.json(
        { ok: false, error: err.issues[0]?.message || 'Revisa las fotos enviadas.' },
        { status: 400 }
      )
    }
    console.error('[POST /api/catalog/assistant/analyze]', err)
    return NextResponse.json(
      { ok: false, error: 'No se pudieron analizar las fotos.' },
      { status: 500 }
    )
  }
}
