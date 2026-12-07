import type { OfferingType, PrismaClient } from '@prisma/client'
import { z } from 'zod'
import {
  buildSalesPrompt,
  generateSalesReply,
  type ChatTurn,
  type SalesReply,
} from '@/lib/ai/sales-agent'
import { getNiche } from '@/lib/business/niches'
import { extractBusinessFicha } from '@/lib/profile/business-profile-schema'

/** Créditos que cuesta cada respuesta del probador de la vendedora. */
export const SALES_LAB_COST = 1
export const SALES_LAB_HISTORY_LIMIT = 16
export const SALES_LAB_CHARGE_DESCRIPTION = 'Probador de vendedora IA'

export const chatTurnSchema = z.object({
  from: z.enum(['cliente', 'negocio']),
  text: z.string().trim().min(1).max(2000),
})

export const salesLabReplyInput = z.object({
  message: z
    .string()
    .trim()
    .min(1, 'Escribe un mensaje de prueba como si fueras un cliente.')
    .max(1500, 'El mensaje es demasiado largo (máximo 1,500 caracteres).'),
  history: z.array(chatTurnSchema).max(30).optional().default([]),
  customerName: z.string().trim().max(80).optional().nullable(),
})

export type SalesLabReplyInput = z.input<typeof salesLabReplyInput>

export class SalesLabError extends Error {
  constructor(
    public readonly code: 'NOT_FOUND' | 'NO_CREDITS' | 'AI_ERROR',
    message: string,
    public readonly status: number
  ) {
    super(message)
    this.name = 'SalesLabError'
  }
}

export interface SalesLabTurnDeps {
  charge: () => Promise<{ ok: true } | { ok: false; error: string; status: 401 | 402 }>
  refund: () => Promise<void>
  /** Inyectable en pruebas para nunca llamar a Gemini real. */
  generate?: (prompt: string) => Promise<SalesReply>
}

export interface SalesLabTurnResult {
  reply: SalesReply
  creditsBalance: number
}

/** Genera ejemplos reales de primer mensaje según el giro y catálogo del negocio. */
export function buildStarterExamples(
  business: { nicheKey: string; serviceAreas: string[] },
  offerings: { name: string; type: OfferingType }[]
): string[] {
  const niche = getNiche(business.nicheKey)
  const first = offerings[0]
  const second = offerings[1]
  const area = business.serviceAreas[0]

  const examples: string[] = []

  if (first) {
    examples.push(`Hola, ¿qué precio tiene ${first.name}?`)
  } else {
    examples.push(`Hola, ¿qué ${niche.offeringLabel.plural} manejan y en cuánto están?`)
  }

  if (second) {
    examples.push(`¿Qué diferencia hay entre ${first.name} y ${second.name}?`)
  } else if (area) {
    examples.push(`¿Atienden en ${area}? Me interesa cotizar hoy.`)
  } else {
    examples.push(`Quiero más información de sus ${niche.offeringLabel.plural}, por favor.`)
  }

  if (niche.kind === 'SERVICES') {
    examples.push('Quiero agendar una cita para esta semana, ¿qué datos necesitan?')
  } else {
    examples.push('Me interesa comprar hoy, ¿qué datos necesitan para hacer mi pedido?')
  }

  examples.push('Tengo un problema con una compra anterior, ¿puedo hablar con una persona?')

  return examples
}

/** Arma exactamente el mismo prompt de WhatsApp con los datos y catálogo real del negocio. */
export async function prepareSalesLabPrompt(
  db: PrismaClient,
  businessId: string,
  raw: SalesLabReplyInput
): Promise<{ prompt: string; offeringsCount: number }> {
  const input = salesLabReplyInput.parse(raw)

  const [business, offerings] = await Promise.all([
    db.business.findUnique({
      where: { id: businessId },
      select: {
        id: true,
        name: true,
        nicheKey: true,
        description: true,
        tone: true,
        serviceAreas: true,
        currency: true,
        settings: true,
      },
    }),
    db.offering.findMany({
      where: { businessId, isActive: true },
      orderBy: { createdAt: 'asc' },
      take: 60,
      select: {
        name: true,
        type: true,
        description: true,
        price: true,
        compareAtPrice: true,
        durationMinutes: true,
        imageUrls: true,
        details: true,
      },
    }),
  ])

  if (!business) {
    throw new SalesLabError('NOT_FOUND', 'No se encontró el negocio activo.', 404)
  }

  const turns: ChatTurn[] = [
    ...input.history.map((t) => ({ from: t.from, text: t.text })),
    { from: 'cliente' as const, text: input.message },
  ].slice(-SALES_LAB_HISTORY_LIMIT)

  const prompt = buildSalesPrompt(
    {
      name: business.name,
      nicheKey: business.nicheKey,
      description: business.description,
      tone: business.tone,
      serviceAreas: business.serviceAreas,
      currency: business.currency,
      ficha: extractBusinessFicha(business.settings),
    },
    offerings.map((o) => ({
      name: o.name,
      type: o.type,
      description: o.description,
      price: o.price.toString(),
      compareAtPrice: o.compareAtPrice?.toString() ?? null,
      durationMinutes: o.durationMinutes,
      hasPhotos: o.imageUrls.length > 0,
      details: o.details,
    })),
    turns,
    input.customerName?.trim() || null
  )

  return { prompt, offeringsCount: offerings.length }
}

/**
 * Ejecuta una respuesta de práctica sin guardar contactos ni mensajes en la base.
 * Cobra antes de llamar a la IA y reembolsa automáticamente si falla.
 */
export async function executeSalesLabTurn(
  db: PrismaClient,
  businessId: string,
  raw: SalesLabReplyInput,
  deps: SalesLabTurnDeps
): Promise<SalesLabTurnResult> {
  const { prompt } = await prepareSalesLabPrompt(db, businessId, raw)

  const chargeResult = await deps.charge()
  if (!chargeResult.ok) {
    throw new SalesLabError('NO_CREDITS', chargeResult.error, chargeResult.status)
  }

  let reply: SalesReply
  try {
    reply = deps.generate ? await deps.generate(prompt) : await generateSalesReply(prompt)
  } catch {
    await deps.refund()
    throw new SalesLabError(
      'AI_ERROR',
      'La vendedora IA no pudo responder en este momento. Se devolvió tu crédito.',
      502
    )
  }

  const updatedBusiness = await db.business.findUnique({
    where: { id: businessId },
    select: { creditsBalance: true },
  })

  return {
    reply,
    creditsBalance: updatedBusiness?.creditsBalance ?? 0,
  }
}
