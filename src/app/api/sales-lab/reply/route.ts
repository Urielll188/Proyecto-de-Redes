import { NextResponse } from 'next/server'
import { ZodError } from 'zod'
import { prisma } from '@/lib/prisma'
import { BusinessAccessError, requireBusiness } from '@/lib/business/context'
import { refundCredits, type Charge } from '@/lib/billing/ai-credits'
import { chargeActiveBusiness } from '@/lib/billing/with-credits'
import {
  SALES_LAB_CHARGE_DESCRIPTION,
  SALES_LAB_COST,
  SalesLabError,
  executeSalesLabTurn,
} from '@/lib/sales-lab/sales-lab'

export async function POST(request: Request) {
  try {
    const ctx = await requireBusiness({ permission: 'business.edit', module: 'ventas_ia' })

    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { ok: false, error: 'Los datos enviados no son válidos.' },
        { status: 400 }
      )
    }

    let activeCharge: Charge | null = null

    const result = await executeSalesLabTurn(prisma, ctx.business.id, body, {
      charge: async () => {
        const charged = await chargeActiveBusiness(SALES_LAB_COST, SALES_LAB_CHARGE_DESCRIPTION)
        if (!charged.charge) {
          return { ok: false, error: charged.error, status: charged.status }
        }
        activeCharge = charged.charge
        return { ok: true }
      },
      refund: async () => {
        if (activeCharge) {
          await refundCredits(prisma, activeCharge)
        }
      },
    })

    return NextResponse.json({
      ok: true,
      reply: result.reply,
      creditsBalance: result.creditsBalance,
    })
  } catch (err) {
    if (err instanceof BusinessAccessError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status })
    }
    if (err instanceof SalesLabError) {
      return NextResponse.json(
        { ok: false, error: err.message, code: err.code },
        { status: err.status }
      )
    }
    if (err instanceof ZodError) {
      return NextResponse.json(
        { ok: false, error: err.issues[0]?.message || 'Revisa tu mensaje de prueba.' },
        { status: 400 }
      )
    }
    console.error('[POST /api/sales-lab/reply]', err)
    return NextResponse.json(
      { ok: false, error: 'No se pudo generar la respuesta de prueba.' },
      { status: 500 }
    )
  }
}
