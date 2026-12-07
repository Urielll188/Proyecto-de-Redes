import { z } from 'zod'

export const offeringFaqItemSchema = z.object({
  q: z.string().trim().min(1).max(300),
  a: z.string().trim().min(1).max(1000),
})

export const offeringDetailsSchema = z.object({
  facts: z.array(z.string().trim().min(1).max(300)).max(30).default([]),
  audience: z.string().trim().max(400).optional().nullable(),
  sellingPoints: z.array(z.string().trim().min(1).max(300)).max(15).default([]),
  faq: z.array(offeringFaqItemSchema).max(20).default([]),
  condition: z.string().trim().max(80).optional().nullable(),
  stock: z
    .union([
      z.number().int().min(0).max(999_999),
      z.string().trim().max(80),
      z.null(),
    ])
    .optional(),
  delivery: z.string().trim().max(300).optional().nullable(),
  paymentMethods: z.string().trim().max(300).optional().nullable(),
})

export type OfferingFaqItem = z.infer<typeof offeringFaqItemSchema>
export type OfferingDetails = z.infer<typeof offeringDetailsSchema>
export type OfferingDetailsInput = z.input<typeof offeringDetailsSchema>

/** Lee `Offering.details` desde Prisma Json sin romper si viene vacío o con forma vieja. */
export function parseOfferingDetails(raw: unknown): OfferingDetails | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const parsed = offeringDetailsSchema.safeParse(raw)
  if (!parsed.success) return null
  const d = parsed.data
  const hasContent =
    d.facts.length > 0 ||
    Boolean(d.audience) ||
    d.sellingPoints.length > 0 ||
    d.faq.length > 0 ||
    Boolean(d.condition) ||
    (d.stock !== undefined && d.stock !== null && String(d.stock).trim() !== '') ||
    Boolean(d.delivery) ||
    Boolean(d.paymentMethods)
  return hasContent ? d : null
}
