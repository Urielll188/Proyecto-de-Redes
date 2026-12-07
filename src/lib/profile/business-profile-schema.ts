import { z } from 'zod'

/** Texto que nunca rechaza una respuesta larga: la recorta. */
const clipped = (max: number) =>
  z
    .string()
    .optional()
    .default('')
    .transform((v) => v.trim().slice(0, max))

export const businessFichaSchema = z.object({
  whatWeSell: clipped(1500),
  targetAudience: clipped(1000),
  zone: clipped(800),
  delivery: clipped(1200),
  paymentMethods: clipped(800),
  schedule: clipped(600),
  differentiator: clipped(1000),
  policies: clipped(1500),
  /** Todo lo demás que la entrevista descubrió: precios, preguntas frecuentes, lo que no se debe decir… */
  extras: z
    .array(z.string())
    .optional()
    .default([])
    .transform((list) =>
      Array.from(new Set(list.map((v) => v.trim().slice(0, 500)).filter(Boolean))).slice(0, 80)
    ),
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

// ── Entrevista: lo que comparten la pantalla y el servidor ──

/** Los temas básicos que siempre se cubren; la IA agrega los que haga falta. */
export const INTERVIEW_TOPICS = [
  { key: 'whatWeSell', label: 'Qué vendes' },
  { key: 'targetAudience', label: 'A quién' },
  { key: 'zone', label: 'Zona' },
  { key: 'delivery', label: 'Entregas' },
  { key: 'paymentMethods', label: 'Pagos' },
  { key: 'schedule', label: 'Horario' },
  { key: 'differentiator', label: 'Lo que te hace diferente' },
  { key: 'policies', label: 'Políticas' },
] as const

export const FIRST_QUESTION =
  'Para empezar, cuéntame con tus palabras: ¿qué vendes, cuáles son tus productos principales y más o menos en qué rango de precios andan?'

export const interviewTurnSchema = z.object({
  role: z.enum(['owner', 'assistant']),
  text: z
    .string()
    .trim()
    .min(1)
    .transform((v) => v.slice(0, 4000)),
})

export type InterviewTurn = z.infer<typeof interviewTurnSchema>

export const savedInterviewSchema = z.object({
  history: z.array(interviewTurnSchema).catch([]),
  pending: z.array(z.string()).catch([]),
  ready: z.boolean().catch(false),
  finished: z.boolean().catch(false),
})
export type SavedInterview = z.infer<typeof savedInterviewSchema>

export function extractSavedInterview(settings: unknown): SavedInterview | null {
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) return null
  const parsed = savedInterviewSchema.safeParse((settings as Record<string, unknown>).entrevista)
  return parsed.success ? parsed.data : null
}

