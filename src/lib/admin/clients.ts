import type { PrismaClient } from '@prisma/client'
import { z } from 'zod'
import { createBusiness } from '@/lib/business/service'
import { createBusinessInvite } from '@/lib/team/invites'

const blankToUndefined = (value: unknown) => (typeof value === 'string' && value.trim() === '' ? undefined : value)
const money = z.coerce.number('Escribe un monto válido').min(0, 'El monto no puede ser negativo').max(9_999_999)
const date = z.coerce.date('Fecha inválida')

export const PAYMENT_METHODS = ['Efectivo', 'Transferencia', 'Tarjeta', 'Cortesía', 'Otro'] as const

export const registerClientInput = z.object({
  name: z.string().trim().min(2, 'Escribe el nombre del negocio').max(80),
  nicheKey: z.string().trim().min(1),
  whatsappNumber: z.preprocess(blankToUndefined, z.string().optional()),
  ownerEmail: z.preprocess(blankToUndefined, z.string().trim().toLowerCase().pipe(z.email('El correo del cliente no es válido')).optional()),
  agreement: z.preprocess(blankToUndefined, z.string().trim().max(2000).optional()),
  monthlyAmount: z.preprocess(blankToUndefined, money.optional()),
  nextPaymentAt: z.preprocess(blankToUndefined, date.optional()),
})

export const recordPaymentInput = z.object({
  businessId: z.uuid(),
  amount: money,
  method: z.enum(PAYMENT_METHODS),
  concept: z.string().trim().min(2, 'Escribe qué te pagaron').max(160),
  credits: z.coerce.number('Escribe cuántos créditos').int('Los créditos van sin decimales').min(-10_000).max(10_000),
  nextPaymentAt: z.preprocess(blankToUndefined, date.optional()),
})

export const updateAgreementInput = registerClientInput
  .pick({ agreement: true, monthlyAmount: true, nextPaymentAt: true })
  .extend({ businessId: z.uuid() })

/** Da acceso de dueño al cliente: directo si ya tiene cuenta; si no, queda listo para cuando entre con ese correo. */
export async function giveClientAccess(db: PrismaClient, businessId: string, adminId: string, email: string) {
  const user = await db.user.findUnique({ where: { email }, select: { id: true } })
  if (user) {
    await db.businessMember.upsert({
      where: { businessId_userId: { businessId, userId: user.id } },
      create: { businessId, userId: user.id, role: 'OWNER' },
      update: {},
    })
    return
  }
  await createBusinessInvite(db, { businessId, invitedById: adminId, actorRole: 'OWNER', email, role: 'OWNER', expiresInDays: 365 })
}

/** Registra un negocio. Quien lo registra queda como dueño para poder configurarlo; el cliente se suma si hay correo. */
export async function registerClient(db: PrismaClient, adminId: string, raw: unknown) {
  const { ownerEmail, agreement, monthlyAmount, nextPaymentAt, ...business } = registerClientInput.parse(raw)
  const created = await createBusiness(db, adminId, business)
  await db.clientAccount.create({ data: { businessId: created.id, agreement, monthlyAmount, nextPaymentAt } })
  if (ownerEmail) await giveClientAccess(db, created.id, adminId, ownerEmail)
  return created
}

export class NotEnoughCreditsError extends Error {}

/** Guarda el pago y entrega los créditos en una sola operación. Créditos negativos = corrección; nunca deja saldo bajo cero. */
export async function recordPayment(db: PrismaClient, adminId: string, raw: unknown) {
  const { businessId, amount, method, concept, credits, nextPaymentAt } = recordPaymentInput.parse(raw)
  return db.$transaction(async (tx) => {
    const updated = await tx.business.updateMany({
      where: { id: businessId, creditsBalance: { gte: Math.max(0, -credits) } },
      data: { creditsBalance: { increment: credits } },
    })
    if (updated.count === 0) throw new NotEnoughCreditsError('El negocio no tiene tantos créditos para quitar.')
    const { creditsBalance, currency } = await tx.business.findUniqueOrThrow({ where: { id: businessId } })
    const payment = await tx.payment.create({ data: { businessId, amount, currency, method, concept, credits, recordedById: adminId } })
    if (credits !== 0) {
      await tx.creditTransaction.create({
        data: { businessId, userId: adminId, amount: credits, balanceAfter: creditsBalance, type: 'PURCHASE', description: concept },
      })
    }
    if (nextPaymentAt) {
      await tx.clientAccount.upsert({ where: { businessId }, create: { businessId, nextPaymentAt }, update: { nextPaymentAt } })
    }
    return payment
  })
}

export async function updateAgreement(db: PrismaClient, raw: unknown) {
  const { businessId, agreement = null, monthlyAmount = null, nextPaymentAt = null } = updateAgreementInput.parse(raw)
  const data = { agreement, monthlyAmount, nextPaymentAt }
  return db.clientAccount.upsert({ where: { businessId }, create: { businessId, ...data }, update: data })
}
