import type { PrismaClient } from '@prisma/client'

/**
 * Cobro de créditos por usar IA o recursos del servidor. El saldo es del NEGOCIO.
 * Las cuentas nuevas empiezan en 0: pueden ver el panel, pero no gastan nada hasta pagar.
 */

export const NO_CREDITS_MESSAGE = 'Tu negocio no tiene créditos. Activa un plan o compra una recarga en Créditos y Facturación.'

type Db = Pick<PrismaClient, '$transaction'>

export interface Charge {
  businessId: string
  userId: string
  /** 0 = no descuenta, pero exige tener saldo */
  cost: number
  description: string
}

/** Descuenta de forma atómica (nunca deja saldo negativo). Devuelve false si no alcanza. */
export async function chargeCredits(db: Db, { businessId, userId, cost, description }: Charge): Promise<boolean> {
  return db.$transaction(async (tx) => {
    const charged = await tx.business.updateMany({
      where: { id: businessId, creditsBalance: { gte: Math.max(cost, 1) } },
      data: { creditsBalance: { decrement: cost } },
    })
    if (charged.count === 0) return false
    if (cost > 0) {
      const { creditsBalance } = await tx.business.findUniqueOrThrow({ where: { id: businessId }, select: { creditsBalance: true } })
      await tx.creditTransaction.create({
        data: { businessId, userId, amount: -cost, balanceAfter: creditsBalance, type: 'AI_GENERATION', description },
      })
    }
    return true
  })
}

/** Devuelve lo cobrado cuando la operación falla. */
export async function refundCredits(db: Db, { businessId, userId, cost, description }: Charge): Promise<void> {
  if (cost <= 0) return
  await db.$transaction(async (tx) => {
    const { creditsBalance } = await tx.business.update({
      where: { id: businessId },
      data: { creditsBalance: { increment: cost } },
      select: { creditsBalance: true },
    })
    await tx.creditTransaction.create({
      data: { businessId, userId, amount: cost, balanceAfter: creditsBalance, type: 'REFUND', description: `Reembolso: ${description}` },
    })
  })
}
