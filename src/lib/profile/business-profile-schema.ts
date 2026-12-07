import { z } from 'zod'

export const businessFichaSchema = z.object({
  whatWeSell: z.string().trim().max(600).optional().default(''),
  targetAudience: z.string().trim().max(600).optional().default(''),
  zone: z.string().trim().max(300).optional().default(''),
  delivery: z.string().trim().max(600).optional().default(''),
  paymentMethods: z.string().trim().max(600).optional().default(''),
  schedule: z.string().trim().max(300).optional().default(''),
  differentiator: z.string().trim().max(600).optional().default(''),
  policies: z.string().trim().max(800).optional().default(''),
  updatedAt: z.string().optional(),
})

export type BusinessFicha = z.infer<typeof businessFichaSchema>

export const strategyPostTemplateSchema = z.object({
  channel: z.string().trim().min(1).max(120),
  title: z.string().trim().min(1).max(160),
  message: z.string().trim().min(1).max(1500),
})

export const businessStrategySchema = z.object({
  idealCustomer: z.string().trim().min(1).max(800),
  whereToFindThem: z.array(z.string().trim().min(1).max(300)).min(1).max(10),
  readyMessages: z.array(strategyPostTemplateSchema).min(1).max(5),
  bundleAndPriceIdeas: z.array(z.string().trim().min(1).max(400)).min(1).max(8),
  metricsToTrack: z.array(z.string().trim().min(1).max(300)).min(1).max(8),
  generatedAt: z.string().optional(),
})

export type BusinessStrategy = z.infer<typeof businessStrategySchema>

export function extractBusinessFicha(settings: unknown): BusinessFicha | null {
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) return null
  const record = settings as Record<string, unknown>
  if (!record.ficha) return null
  const parsed = businessFichaSchema.safeParse(record.ficha)
  return parsed.success ? parsed.data : null
}

export function extractBusinessStrategy(settings: unknown): BusinessStrategy | null {
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) return null
  const record = settings as Record<string, unknown>
  if (!record.estrategia) return null
  const parsed = businessStrategySchema.safeParse(record.estrategia)
  return parsed.success ? parsed.data : null
}
