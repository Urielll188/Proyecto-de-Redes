import { NextResponse } from 'next/server'
import { ZodError } from 'zod'
import { prisma } from '@/lib/prisma'
import { BusinessAccessError, requireBusiness } from '@/lib/business/context'
import { refundCredits, type Charge } from '@/lib/billing/ai-credits'
import { chargeActiveBusiness } from '@/lib/billing/with-credits'
import {
  GroupsError,
  generateMarketplacePostWithAi,
  getGroupsDashboardData,
  markMarketplaceAsPublished,
  marketplaceActionInputSchema,
} from '@/lib/groups/groups'

export async function POST(request: Request) {
  try {
    const ctx = await requireBusiness({ permission: 'marketing.publish', module: 'marketing' })
    const body = await request.json().catch(() => null)
    const parsed = marketplaceActionInputSchema.parse(body)

    if (parsed.action === 'generate') {
      let activeCharge: Charge | null = null
      const result = await generateMarketplacePostWithAi(
        prisma,
        ctx.business.id,
        parsed.offeringId,
        {
          charge: async (cost) => {
            const charged = await chargeActiveBusiness(cost, 'Marketplace · publicación del día con IA')
            if (!charged.charge) {
              return { ok: false, error: charged.error, status: charged.status }
            }
            activeCharge = charged.charge
            return { ok: true }
          },
          refund: async () => {
            if (activeCharge) await refundCredits(prisma, activeCharge)
          },
        }
      )
      return NextResponse.json({ ok: true, ...result })
    }

    await markMarketplaceAsPublished(prisma, ctx.business.id, {
      offeringId: parsed.offeringId ?? null,
      title: parsed.title,
      description: parsed.description,
    })
    const state = await getGroupsDashboardData(prisma, ctx.business.id)
    return NextResponse.json({ ok: true, state })
  } catch (err) {
    if (err instanceof BusinessAccessError || err instanceof GroupsError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status })
    }
    if (err instanceof ZodError) {
      return NextResponse.json(
        { ok: false, error: err.issues[0]?.message || 'Revisa los datos enviados.' },
        { status: 400 }
      )
    }
    console.error('[POST /api/groups/marketplace]', err)
    return NextResponse.json(
      { ok: false, error: 'No se pudo procesar la publicación de Marketplace.' },
      { status: 500 }
    )
  }
}
