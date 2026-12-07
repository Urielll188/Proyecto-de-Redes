import { NextResponse } from 'next/server'
import { ZodError } from 'zod'
import { prisma } from '@/lib/prisma'
import { BusinessAccessError, requireBusiness } from '@/lib/business/context'
import { refundCredits, type Charge } from '@/lib/billing/ai-credits'
import { chargeActiveBusiness } from '@/lib/billing/with-credits'
import { GroupsError, generateGroupPostWithAi } from '@/lib/groups/groups'

interface RouteContext {
  params: Promise<{ id: string }>
}

export async function POST(request: Request, { params }: RouteContext) {
  try {
    const ctx = await requireBusiness({ permission: 'marketing.publish', module: 'marketing' })
    const { id } = await params
    const body = (await request.json().catch(() => ({}))) ?? {}

    let activeCharge: Charge | null = null
    const result = await generateGroupPostWithAi(
      prisma,
      ctx.business.id,
      id,
      {
        offeringId: typeof body.offeringId === 'string' ? body.offeringId : null,
        storeBaseUrl: process.env.NEXT_PUBLIC_APP_URL || '',
      },
      {
        charge: async (cost) => {
          const charged = await chargeActiveBusiness(cost, 'Grupos de Facebook · texto con IA')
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
  } catch (err) {
    if (err instanceof BusinessAccessError || err instanceof GroupsError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status })
    }
    if (err instanceof ZodError) {
      return NextResponse.json(
        { ok: false, error: err.issues[0]?.message || 'Datos inválidos.' },
        { status: 400 }
      )
    }
    console.error('[POST /api/groups/[id]/generate]', err)
    return NextResponse.json(
      { ok: false, error: 'No se pudo generar el texto para este grupo.' },
      { status: 500 }
    )
  }
}
