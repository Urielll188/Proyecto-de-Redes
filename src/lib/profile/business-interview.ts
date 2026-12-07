import { GoogleGenAI, Type } from '@google/genai'
import { AI_LIMITS, FAST_THINKING, nextAttemptSignal } from '@/lib/ai/time-limit'
import { Prisma, type PrismaClient } from '@prisma/client'
import { z } from 'zod'
import { getNiche } from '@/lib/business/niches'
import {
  businessFichaSchema,
  businessStrategySchema,
  type BusinessFicha,
  type BusinessStrategy,
} from './business-profile-schema'

const MODELS = ['gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-flash-latest']

export const INTERVIEW_CREDIT_COST = 1

export const INTERVIEW_TOPICS = [
  {
    key: 'whatWeSell',
    label: 'Qué vendes',
    question: 'Para empezar, ¿qué vendes exactamente y cuáles son tus productos o servicios principales?',
  },
  {
    key: 'targetAudience',
    label: 'A quién le vendes',
    question: '¿A quién le vendes principalmente? (por ejemplo: personas, familias, estudiantes o negocios)',
  },
  {
    key: 'zone',
    label: 'Zona',
    question: '¿En qué zonas, colonias o ciudades atiendes o haces envíos?',
  },
  {
    key: 'delivery',
    label: 'Cómo entregas',
    question: '¿Cómo entregas tus pedidos o servicios? (entrega personal, punto de entrega, envío por paquetería, tiempos)',
  },
  {
    key: 'paymentMethods',
    label: 'Formas de pago',
    question: '¿Qué formas de pago aceptas? (efectivo, transferencia, tarjeta, pago contra entrega)',
  },
  {
    key: 'schedule',
    label: 'Horario',
    question: '¿Cuál es tu horario de atención y de entregas?',
  },
  {
    key: 'differentiator',
    label: 'Qué te hace diferente',
    question: '¿Qué hace especial a tu negocio frente a otros que venden algo parecido?',
  },
  {
    key: 'policies',
    label: 'Políticas',
    question: 'Por último, ¿qué políticas manejas para apartados, cambios, devoluciones o garantías?',
  },
] as const

export class BusinessInterviewError extends Error {
  constructor(
    public readonly code: 'NOT_FOUND' | 'NO_CREDITS' | 'AI_ERROR',
    message: string,
    public readonly status: number
  ) {
    super(message)
    this.name = 'BusinessInterviewError'
  }
}

export const interviewTurnSchema = z.object({
  role: z.enum(['owner', 'assistant']),
  text: z.string().trim().min(1).max(2000),
})

export const interviewInputSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, 'Escribe tu respuesta para continuar la entrevista.')
    .max(1500),
  history: z.array(interviewTurnSchema).max(40).optional().default([]),
  draftFicha: businessFichaSchema.optional().default({
    whatWeSell: '',
    targetAudience: '',
    zone: '',
    delivery: '',
    paymentMethods: '',
    schedule: '',
    differentiator: '',
    policies: '',
  }),
})

export type InterviewTurn = z.infer<typeof interviewTurnSchema>
export type InterviewInput = z.input<typeof interviewInputSchema>

export interface InterviewAiOutput {
  reply: string
  completed: boolean
  ficha: BusinessFicha
  description?: string | null
  tone?: string | null
  serviceAreas?: string[]
  estrategia?: BusinessStrategy | null
}

const INTERVIEW_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    reply: {
      type: Type.STRING,
      description: 'Respuesta breve en español sencillo. Si faltan temas, haz la siguiente pregunta (1 o 2 preguntas cortas). Si ya terminó, felicita y resume brevemente.',
    },
    completed: {
      type: Type.BOOLEAN,
      description: 'true solo cuando ya se cubrieron los 8 temas (o el dueño indicó que ya con eso)',
    },
    ficha: {
      type: Type.OBJECT,
      properties: {
        whatWeSell: { type: Type.STRING },
        targetAudience: { type: Type.STRING },
        zone: { type: Type.STRING },
        delivery: { type: Type.STRING },
        paymentMethods: { type: Type.STRING },
        schedule: { type: Type.STRING },
        differentiator: { type: Type.STRING },
        policies: { type: Type.STRING },
      },
      required: [
        'whatWeSell',
        'targetAudience',
        'zone',
        'delivery',
        'paymentMethods',
        'schedule',
        'differentiator',
        'policies',
      ],
    },
    description: {
      type: Type.STRING,
      description: 'Cuando completed=true: descripción clara y comercial del negocio (2-4 frases).',
    },
    tone: {
      type: Type.STRING,
      description: 'Cuando completed=true: tono de voz recomendado para la vendedora IA.',
    },
    serviceAreas: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Cuando completed=true: lista limpia de zonas o ciudades donde atiende.',
    },
    estrategia: {
      type: Type.OBJECT,
      description: 'Obligatorio cuando completed=true: estrategia práctica de ventas adaptada al negocio.',
      properties: {
        idealCustomer: { type: Type.STRING },
        whereToFindThem: { type: Type.ARRAY, items: { type: Type.STRING } },
        readyMessages: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              channel: { type: Type.STRING },
              title: { type: Type.STRING },
              message: { type: Type.STRING },
            },
            required: ['channel', 'title', 'message'],
          },
        },
        bundleAndPriceIdeas: { type: Type.ARRAY, items: { type: Type.STRING } },
        metricsToTrack: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: [
        'idealCustomer',
        'whereToFindThem',
        'readyMessages',
        'bundleAndPriceIdeas',
        'metricsToTrack',
      ],
    },
  },
  required: ['reply', 'completed', 'ficha'],
}

export function countCompletedTopics(ficha: BusinessFicha): number {
  const keys = INTERVIEW_TOPICS.map((t) => t.key)
  return keys.filter((key) => Boolean(ficha[key]?.trim())).length
}

async function defaultInterviewGenerator(params: {
  business: { name: string; nicheKey: string; currency: string }
  offeringsSample: string[]
  draftFicha: BusinessFicha
  history: InterviewTurn[]
  message: string
}): Promise<InterviewAiOutput> {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) throw new Error('Falta GEMINI_API_KEY')

  const niche = getNiche(params.business.nicheKey)
  const ai = new GoogleGenAI({ apiKey })

  const chatLog = [
    ...params.history,
    { role: 'owner' as const, text: params.message },
  ]
    .map((t) => `${t.role === 'owner' ? 'DUEÑO' : 'ASISTENTE'}: ${t.text}`)
    .join('\n')

  const prompt = `Eres un consultor práctico de ventas entrevistando al dueño de "${params.business.name}" (${niche.name}, moneda ${params.business.currency}).
${params.offeringsSample.length > 0 ? `Algunos productos/servicios en su catálogo: ${params.offeringsSample.join(', ')}.\n` : ''}
OBJETIVO:
Cubrir estos 8 temas en una charla corta y amigable en español sencillo (sin tecnicismos):
1. whatWeSell: qué vende
2. targetAudience: a quién le vende
3. zone: zona o ciudades que atiende
4. delivery: cómo entrega o envía
5. paymentMethods: formas de pago
6. schedule: horario de atención
7. differentiator: qué lo hace diferente
8. policies: políticas (apartados, cambios, devoluciones o garantías)

REGLAS:
1. Actualiza el objeto "ficha" conservando todo lo que ya se sabía y agregando lo nuevo que respondió el dueño.
2. Si todavía faltan temas vacíos en "ficha", marca completed=false y haz la siguiente pregunta (máximo 1 o 2 temas a la vez, de forma natural).
3. En cuanto los 8 temas estén respondidos (o el dueño diga que ya quiere terminar), marca completed=true y genera además:
   - "description": descripción vendedora clara del negocio (2 a 4 frases).
   - "tone": tono de voz ideal para su vendedora IA de WhatsApp.
   - "serviceAreas": lista limpia de zonas/ciudades.
   - "estrategia": estrategia práctica de ventas con:
     * idealCustomer: quién es el cliente ideal
     * whereToFindThem: canales concretos donde encontrarlo (si vende a personas: incluir canales reales como Facebook Marketplace, grupos locales de Facebook, estados de WhatsApp, TikTok/Instagram, escuelas y universidades si aplica)
     * readyMessages: EXACTAMENTE 3 mensajes listos para copiar y publicar (indicando canal, título y texto completo listo para usar)
     * bundleAndPriceIdeas: 3 a 5 ideas prácticas de paquetes, promociones o precios
     * metricsToTrack: 3 a 5 métricas simples que el dueño debe revisar cada semana

FICHA ACTUAL:
${JSON.stringify(params.draftFicha)}

CONVERSACIÓN:
${chatLog}

Responde solo con el JSON pedido.`

  let lastError: unknown
  const startedAt = Date.now()
  for (const model of MODELS) {
    const abortSignal = nextAttemptSignal(startedAt, AI_LIMITS.reply)
    if (!abortSignal) break
    try {
      const res = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: INTERVIEW_RESPONSE_SCHEMA,
          temperature: 0.4,
          thinkingConfig: FAST_THINKING,
          abortSignal,
        },
      })
      if (res.text) {
        return JSON.parse(res.text) as InterviewAiOutput
      }
    } catch (err) {
      lastError = err
    }
  }
  throw lastError instanceof Error ? lastError : new Error('No se pudo continuar la entrevista.')
}

export interface InterviewDeps {
  charge: (cost: number) => Promise<{ ok: true } | { ok: false; error: string; status: 401 | 402 }>
  refund: () => Promise<void>
  generateWithAi?: typeof defaultInterviewGenerator
}

export async function runBusinessInterviewTurn(
  db: PrismaClient,
  businessId: string,
  raw: InterviewInput,
  deps: InterviewDeps
): Promise<{
  reply: string
  completed: boolean
  progress: number
  totalQuestions: number
  ficha: BusinessFicha
  description: string | null
  tone: string | null
  serviceAreas: string[]
  estrategia: BusinessStrategy | null
  creditsBalance: number
}> {
  const input = interviewInputSchema.parse(raw)

  const [business, offerings] = await Promise.all([
    db.business.findUnique({
      where: { id: businessId },
      select: {
        id: true,
        name: true,
        nicheKey: true,
        currency: true,
        description: true,
        tone: true,
        serviceAreas: true,
        settings: true,
      },
    }),
    db.offering.findMany({
      where: { businessId, isActive: true },
      orderBy: { createdAt: 'desc' },
      take: 10,
      select: { name: true },
    }),
  ])

  if (!business) {
    throw new BusinessInterviewError('NOT_FOUND', 'No se encontró el negocio activo.', 404)
  }

  const chargeRes = await deps.charge(INTERVIEW_CREDIT_COST)
  if (!chargeRes.ok) {
    throw new BusinessInterviewError('NO_CREDITS', chargeRes.error, chargeRes.status)
  }

  let aiOut: InterviewAiOutput
  try {
    const generator = deps.generateWithAi ?? defaultInterviewGenerator
    aiOut = await generator({
      business,
      offeringsSample: offerings.map((o) => o.name),
      draftFicha: input.draftFicha,
      history: input.history,
      message: input.message,
    })
  } catch {
    await deps.refund()
    throw new BusinessInterviewError(
      'AI_ERROR',
      'No se pudo procesar tu respuesta en este momento. Se devolvió tu crédito.',
      502
    )
  }

  const normalizedFicha = businessFichaSchema.parse({
    ...input.draftFicha,
    ...aiOut.ficha,
    updatedAt: new Date().toISOString(),
  })

  const progress = countCompletedTopics(normalizedFicha)
  const completed = Boolean(aiOut.completed)

  let savedDescription = business.description
  let savedTone = business.tone
  let savedAreas = business.serviceAreas
  let savedStrategy: BusinessStrategy | null = null

  if (completed) {
    const parsedStrategy = aiOut.estrategia
      ? businessStrategySchema.safeParse({
          ...aiOut.estrategia,
          generatedAt: new Date().toISOString(),
        })
      : null

    savedStrategy = parsedStrategy?.success ? parsedStrategy.data : null
    savedDescription = aiOut.description?.trim() || business.description || normalizedFicha.whatWeSell || null
    savedTone = aiOut.tone?.trim() || business.tone || getNiche(business.nicheKey).defaultTone

    const cleanAreas = Array.isArray(aiOut.serviceAreas)
      ? Array.from(
          new Set(
            aiOut.serviceAreas
              .map((a) => String(a).trim())
              .filter(Boolean)
              .slice(0, 50)
          )
        )
      : []
    if (cleanAreas.length > 0) {
      savedAreas = cleanAreas
    }

    const existingSettings =
      business.settings && typeof business.settings === 'object' && !Array.isArray(business.settings)
        ? (business.settings as Record<string, unknown>)
        : {}

    const nextSettings: Record<string, unknown> = {
      ...existingSettings,
      ficha: normalizedFicha,
      ...(savedStrategy ? { estrategia: savedStrategy } : {}),
    }

    await db.business.update({
      where: { id: business.id },
      data: {
        description: savedDescription,
        tone: savedTone,
        serviceAreas: savedAreas,
        settings: nextSettings as Prisma.InputJsonValue,
      },
    })
  }

  const updatedBusiness = await db.business.findUnique({
    where: { id: business.id },
    select: { creditsBalance: true },
  })

  return {
    reply:
      aiOut.reply?.trim() ||
      (completed
        ? 'Listo, guardé la ficha de tu negocio y tu estrategia de ventas.'
        : 'Gracias, sigamos con la siguiente pregunta.'),
    completed,
    progress,
    totalQuestions: INTERVIEW_TOPICS.length,
    ficha: normalizedFicha,
    description: savedDescription,
    tone: savedTone,
    serviceAreas: savedAreas,
    estrategia: savedStrategy,
    creditsBalance: updatedBusiness?.creditsBalance ?? 0,
  }
}
