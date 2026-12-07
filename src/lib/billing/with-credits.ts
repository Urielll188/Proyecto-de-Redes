import 'server-only'
import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getBusinessContext } from '@/lib/business/context'
import { chargeCredits, NO_CREDITS_MESSAGE, refundCredits, type Charge } from './ai-credits'

/** Cobra al negocio activo. Devuelve el cobro (para poder reembolsarlo) o el error. */
export async function chargeActiveBusiness(
  cost: number,
  description: string
): Promise<{ charge: Charge; error: null } | { charge: null; error: string; status: 401 | 402 }> {
  const ctx = await getBusinessContext()
  if (!ctx) return { charge: null, error: 'Inicia sesión para continuar', status: 401 }
  const charge = { businessId: ctx.business.id, userId: ctx.user.id, cost, description }
  if (!(await chargeCredits(prisma, charge))) return { charge: null, error: NO_CREDITS_MESSAGE, status: 402 }
  return { charge, error: null }
}

/** Envuelve una ruta: cobra antes de ejecutarla y reembolsa si falla. */
export function withCredits<R extends Request>(cost: number, description: string, handler: (req: R) => Promise<Response>) {
  return async (req: R): Promise<Response> => {
    const result = await chargeActiveBusiness(cost, description)
    if (!result.charge) {
      return NextResponse.json({ success: false, ok: false, error: result.error }, { status: result.status })
    }
    try {
      const res = await handler(req)
      if (!res.ok) await refundCredits(prisma, result.charge)
      return res
    } catch (err) {
      await refundCredits(prisma, result.charge)
      throw err
    }
  }
}
