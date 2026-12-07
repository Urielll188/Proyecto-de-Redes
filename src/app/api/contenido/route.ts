import { NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { ZodError } from 'zod'
import { prisma } from '@/lib/prisma'
import { BusinessAccessError, requireBusiness } from '@/lib/business/context'
import { refundCredits, type Charge } from '@/lib/billing/ai-credits'
import { chargeActiveBusiness } from '@/lib/billing/with-credits'
import { createContentPack, CreateContentError } from '@/lib/content/create'

/** Crea un paquete de contenido (publicación, estado, grupos, video e imagen) con 1 crédito. */
export async function POST(request: Request) {
  try {
    const ctx = await requireBusiness({ permission: 'marketing.publish' })
    const body = await request.json().catch(() => ({}))
    let charge: Charge | null = null
    const result = await createContentPack(prisma, { businessId: ctx.business.id, userId: ctx.user.id }, body, {
      charge: async (cost) => {
        const res = await chargeActiveBusiness(cost, 'Crear contenido con IA')
        if (!res.charge) return { ok: false, error: res.error, status: res.status }
        charge = res.charge
        return { ok: true }
      },
      refund: async () => {
        if (charge) await refundCredits(prisma, charge)
      },
    })
    revalidatePath('/dashboard/history')
    return NextResponse.json({ ok: true, ...result })
  } catch (err) {
    if (err instanceof BusinessAccessError || err instanceof CreateContentError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status })
    }
    if (err instanceof ZodError) {
      return NextResponse.json({ ok: false, error: 'Revisa lo que elegiste e intenta de nuevo.' }, { status: 400 })
    }
    console.error('[POST /api/contenido]', err)
    return NextResponse.json({ ok: false, error: 'No se pudo crear el contenido.' }, { status: 500 })
  }
}
