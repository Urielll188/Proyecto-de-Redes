import { NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { ZodError } from 'zod'
import { prisma } from '@/lib/prisma'
import { BusinessAccessError, requireBusiness } from '@/lib/business/context'
import { refundCredits, type Charge } from '@/lib/billing/ai-credits'
import { chargeActiveBusiness } from '@/lib/billing/with-credits'
import {
  BusinessInterviewError,
  countCompletedTopics,
  extractSavedInterview,
  runBusinessInterviewTurn,
} from '@/lib/profile/business-interview'
import { businessFichaSchema } from '@/lib/profile/business-profile-schema'

/** Para retomar la entrevista donde se quedó. */
export async function GET() {
  try {
    const ctx = await requireBusiness({ permission: 'business.edit' })
    const biz = await prisma.business.findUnique({ where: { id: ctx.business.id }, select: { settings: true } })
    const settings = (biz?.settings ?? {}) as Record<string, unknown>
    const ficha = businessFichaSchema.safeParse(settings.ficha)
    const saved = extractSavedInterview(settings)
    return NextResponse.json({
      ok: true,
      ficha: ficha.success ? ficha.data : null,
      progress: ficha.success ? countCompletedTopics(ficha.data) : 0,
      interview: saved,
    })
  } catch (err) {
    if (err instanceof BusinessAccessError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status })
    }
    return NextResponse.json({ ok: false, error: 'No se pudo cargar la entrevista.' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireBusiness({ permission: 'business.edit' })
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { ok: false, error: 'Los datos enviados no son válidos.' },
        { status: 400 }
      )
    }

    let activeCharge: Charge | null = null

    const result = await runBusinessInterviewTurn(prisma, ctx.business.id, body, {
      charge: async (cost) => {
        const charged = await chargeActiveBusiness(cost, 'Entrevista de ficha del negocio con IA')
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

    {
      revalidatePath('/dashboard')
      revalidatePath('/dashboard/negocio')
    }

    return NextResponse.json({ ok: true, ...result })
  } catch (err) {
    if (err instanceof BusinessAccessError || err instanceof BusinessInterviewError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status })
    }
    if (err instanceof ZodError) {
      return NextResponse.json(
        { ok: false, error: err.issues[0]?.message || 'Revisa tu respuesta.' },
        { status: 400 }
      )
    }
    console.error('[POST /api/business/interview]', err)
    return NextResponse.json(
      { ok: false, error: 'No se pudo continuar la entrevista.' },
      { status: 500 }
    )
  }
}
