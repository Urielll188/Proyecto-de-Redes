import { Type } from '@google/genai'
import { generateJsonHedged } from '@/lib/ai/hedged-json'
import { AI_LIMITS } from '@/lib/ai/time-limit'
import { Prisma, type PrismaClient } from '@prisma/client'
import { z } from 'zod'
import { getNiche } from '@/lib/business/niches'
import {
  businessFichaSchema,
  businessStrategySchema,
  type BusinessFicha,
  type BusinessStrategy,
  extractSavedInterview,
  FIRST_QUESTION,
  INTERVIEW_TOPICS,
  interviewTurnSchema,
  type InterviewTurn,
} from './business-profile-schema'

export { extractSavedInterview, FIRST_QUESTION, INTERVIEW_TOPICS, interviewTurnSchema }
export type { InterviewTurn, SavedInterview } from './business-profile-schema'

/**
 * Entrevista del negocio.
 * No tiene un número fijo de preguntas: la IA sigue preguntando hasta que ya no le quedan dudas
 * importantes para vender sin equivocarse. Preguntar es gratis (con tope de respuestas);
 * cobra 1 crédito solo al final, cuando arma la descripción, el tono y la estrategia.
 * Cada respuesta se guarda al momento: si el dueño cierra la ventana, sigue donde se quedó.
 */

export const INTERVIEW_CREDIT_COST = 1
/** Tope de respuestas por entrevista: evita gastar la IA sin fin. */
export const MAX_OWNER_ANSWERS = 60
/** Turnos guardados para retomar la charla. */
const SAVED_TURNS = 80

export class BusinessInterviewError extends Error {
  constructor(
    public readonly code: 'NOT_FOUND' | 'NO_CREDITS' | 'AI_ERROR' | 'TOO_LONG',
    message: string,
    public readonly status: number
  ) {
    super(message)
    this.name = 'BusinessInterviewError'
  }
}

export const interviewInputSchema = z.object({
  /** answer: contestar una pregunta. finish: terminar y crear la estrategia. */
  mode: z.enum(['answer', 'finish']).optional().default('answer'),
  message: z
    .string()
    .trim()
    .max(3000, 'Tu respuesta es muy larga: divídela en dos mensajes.')
    .optional()
    .default(''),
  history: z.array(interviewTurnSchema).optional().default([]),
  draftFicha: businessFichaSchema.optional(),
})

export type InterviewInput = z.input<typeof interviewInputSchema>

/** Lo que devuelve la IA en cada respuesta. */
export interface InterviewAnswerOutput {
  reply: string
  ficha: Partial<Record<(typeof INTERVIEW_TOPICS)[number]['key'], string>>
  newFacts?: string[]
  pending?: string[]
  ready: boolean
}

/** Lo que devuelve la IA al terminar. */
export interface InterviewFinishOutput {
  description?: string | null
  tone?: string | null
  serviceAreas?: string[]
  estrategia?: BusinessStrategy | null
}

const FICHA_PROPS = Object.fromEntries(INTERVIEW_TOPICS.map((t) => [t.key, { type: Type.STRING }]))

const ANSWER_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    reply: {
      type: Type.STRING,
      description:
        'Mensaje corto en español sencillo: reconoce lo que dijo en pocas palabras y haz la siguiente pregunta (una, o dos muy relacionadas). Si ya no quedan dudas, dilo y pide que pulse Terminar.',
    },
    ficha: {
      type: Type.OBJECT,
      description: 'Los 8 temas básicos con TODO lo que se sabe hasta ahora (conserva lo anterior y suma lo nuevo).',
      properties: FICHA_PROPS,
      required: INTERVIEW_TOPICS.map((t) => t.key),
    },
    newFacts: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        'Datos NUEVOS de esta respuesta que no caben en los 8 temas, uno por elemento, autocontenidos (ej. "Envío a todo México por Estafeta: 120 pesos, llega en 3 a 5 días").',
    },
    pending: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Lo que todavía falta saber para vender sin equivocarse, de más a menos importante. Vacío si ya no hay dudas.',
    },
    ready: {
      type: Type.BOOLEAN,
      description: 'true solo si ya no quedan dudas importantes, o el dueño pidió terminar.',
    },
  },
  required: ['reply', 'ficha', 'newFacts', 'pending', 'ready'],
}

const FINISH_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    description: { type: Type.STRING, description: 'Descripción clara y vendedora del negocio (2 a 4 frases).' },
    tone: { type: Type.STRING, description: 'Tono de voz ideal para su vendedora IA.' },
    serviceAreas: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'Zonas o ciudades donde atiende.' },
    estrategia: {
      type: Type.OBJECT,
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
      required: ['idealCustomer', 'whereToFindThem', 'readyMessages', 'bundleAndPriceIdeas', 'metricsToTrack'],
    },
  },
  required: ['description', 'tone', 'serviceAreas', 'estrategia'],
}

interface BusinessBasics {
  name: string
  nicheKey: string
  currency: string
}

function fichaText(ficha: BusinessFicha): string {
  const lines = INTERVIEW_TOPICS.map((t) => `- ${t.label}: ${ficha[t.key] || '(sin dato)'}`)
  if (ficha.extras.length) lines.push('- Otros datos:', ...ficha.extras.map((e) => `  · ${e}`))
  return lines.join('\n')
}

async function askGemini<T>(prompt: string, schema: object, limits: typeof AI_LIMITS.text): Promise<T> {
  const text = await generateJsonHedged({ prompt, schema, limits })
  return JSON.parse(text) as T
}

async function defaultAnswerGenerator(params: {
  business: BusinessBasics
  offeringsSample: string[]
  ficha: BusinessFicha
  history: InterviewTurn[]
  message: string
  answersSoFar: number
}): Promise<InterviewAnswerOutput> {
  const niche = getNiche(params.business.nicheKey)
  const chatLog = [...params.history.slice(-30), { role: 'owner' as const, text: params.message }]
    .map((t) => `${t.role === 'owner' ? 'DUEÑO' : 'TÚ'}: ${t.text}`)
    .join('\n')

  const prompt = `Eres un consultor de ventas que entrevista al dueño de "${params.business.name}" (giro: ${niche.name}, moneda ${params.business.currency}).
Con lo que averigües, una vendedora IA va a contestar a sus clientes por WhatsApp y Facebook. Si le falta un dato, inventa o se equivoca: tu trabajo es que NO le falte nada.
${params.offeringsSample.length ? `Productos en su catálogo: ${params.offeringsSample.join(', ')}.\n` : ''}
CÓMO ENTREVISTAR:
- Español sencillo de México, cálido y directo, sin tecnicismos. Una pregunta por turno (o dos muy relacionadas).
- Exprime la información: si una respuesta es vaga ("barato", "a veces", "depende"), repregunta por el dato concreto (cuánto, cuándo, dónde, cómo).
- Además de los 8 temas básicos, averigua lo que aplique a ESTE negocio, por ejemplo: rangos de precio y si hay descuentos o mayoreo; existencias y cada cuánto llega mercancía; lo que más se vende; costo y tiempo de envío por zona; punto de entrega exacto y horarios; apartados y anticipos; cambios, devoluciones y garantías; facturación; las preguntas que más hacen los clientes y qué se les contesta; objeciones típicas ("está caro", "¿es original?") y cómo responderlas; qué NUNCA debe decir o prometer la vendedora; cuándo pasarle el chat a una persona; redes y lugares donde ya vende.
- No repitas preguntas ya contestadas. No preguntes lo que ya está en la ficha.
- Lleva en "pending" la lista de dudas que quedan. Cuando ya no quede nada importante (o el dueño diga que ya), marca ready=true y en "reply" dile que ya tienes lo necesario y que pulse "Terminar y crear mi estrategia".
- Si el dueño pregunta algo, contéstale breve y sigue con la entrevista.
- Respuestas contestadas hasta ahora: ${params.answersSoFar}. Si pasan de 25, pregunta solo lo indispensable.

FICHA ACTUAL:
${fichaText(params.ficha)}

CONVERSACIÓN:
${chatLog}

Responde solo con el JSON pedido.`

  return askGemini<InterviewAnswerOutput>(prompt, ANSWER_SCHEMA, AI_LIMITS.reply)
}

async function defaultFinishGenerator(params: {
  business: BusinessBasics
  offeringsSample: string[]
  ficha: BusinessFicha
}): Promise<InterviewFinishOutput> {
  const niche = getNiche(params.business.nicheKey)
  const prompt = `Eres un consultor práctico de ventas. Con la ficha de "${params.business.name}" (${niche.name}, moneda ${params.business.currency}) prepara:
- "description": descripción clara y vendedora del negocio (2 a 4 frases), sin inventar nada que no esté en la ficha.
- "tone": tono de voz ideal para su vendedora IA de WhatsApp.
- "serviceAreas": lista limpia de zonas o ciudades donde atiende.
- "estrategia":
  * idealCustomer: quién es su cliente ideal.
  * whereToFindThem: canales concretos donde encontrarlo (si vende a personas, canales reales como Facebook Marketplace, grupos locales de Facebook, estados de WhatsApp, TikTok o Instagram, escuelas si aplica).
  * readyMessages: EXACTAMENTE 3 mensajes listos para copiar y publicar (canal, título y texto completo).
  * bundleAndPriceIdeas: 3 a 5 ideas de paquetes, promociones o precios.
  * metricsToTrack: 3 a 5 números simples para revisar cada semana.
${params.offeringsSample.length ? `Productos en su catálogo: ${params.offeringsSample.join(', ')}.\n` : ''}
FICHA:
${fichaText(params.ficha)}

Responde solo con el JSON pedido.`
  return askGemini<InterviewFinishOutput>(prompt, FINISH_SCHEMA, AI_LIMITS.text)
}

export interface InterviewDeps {
  charge: (cost: number) => Promise<{ ok: true } | { ok: false; error: string; status: 401 | 402 }>
  refund: () => Promise<void>
  answerWithAi?: typeof defaultAnswerGenerator
  finishWithAi?: typeof defaultFinishGenerator
}

export interface InterviewTurnResult {
  reply: string
  completed: boolean
  ready: boolean
  pending: string[]
  progress: number
  totalQuestions: number
  answers: number
  ficha: BusinessFicha
  description: string | null
  tone: string | null
  serviceAreas: string[]
  estrategia: BusinessStrategy | null
  creditsBalance: number
}

export function countCompletedTopics(ficha: BusinessFicha): number {
  return INTERVIEW_TOPICS.filter((t) => Boolean(ficha[t.key]?.trim())).length
}

function settingsObject(settings: unknown): Record<string, unknown> {
  return settings && typeof settings === 'object' && !Array.isArray(settings)
    ? (settings as Record<string, unknown>)
    : {}
}

export async function runBusinessInterviewTurn(
  db: PrismaClient,
  businessId: string,
  raw: InterviewInput,
  deps: InterviewDeps
): Promise<InterviewTurnResult> {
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
        creditsBalance: true,
      },
    }),
    db.offering.findMany({
      where: { businessId, isActive: true },
      orderBy: { createdAt: 'desc' },
      take: 15,
      select: { name: true },
    }),
  ])
  if (!business) throw new BusinessInterviewError('NOT_FOUND', 'No se encontró el negocio activo.', 404)

  const settings = settingsObject(business.settings)
  // Lo guardado en el servidor manda; lo que mande la pantalla solo se usa si aún no hay nada.
  const savedFicha = businessFichaSchema.safeParse(settings.ficha)
  let ficha: BusinessFicha = savedFicha.success
    ? savedFicha.data
    : input.draftFicha ?? businessFichaSchema.parse({})
  const history = input.history.slice(-SAVED_TURNS)
  const answers = history.filter((t) => t.role === 'owner').length
  const offeringsSample = offerings.map((o) => o.name)

  const save = async (extra: Record<string, unknown>) => {
    await db.business.update({
      where: { id: business.id },
      data: { ...extra, settings: { ...settings, ficha, ...((extra.settings as object) ?? {}) } as Prisma.InputJsonValue },
    })
  }

  // ── Responder una pregunta (gratis) ──
  if (input.mode === 'answer') {
    if (!input.message) throw new BusinessInterviewError('TOO_LONG', 'Escribe tu respuesta para continuar.', 400)
    if (answers >= MAX_OWNER_ANSWERS) {
      throw new BusinessInterviewError(
        'TOO_LONG',
        'Ya contestaste muchas preguntas. Pulsa "Terminar y crear mi estrategia" para guardar todo.',
        400
      )
    }
    if (business.creditsBalance < INTERVIEW_CREDIT_COST) {
      throw new BusinessInterviewError(
        'NO_CREDITS',
        'Necesitas al menos 1 crédito para la entrevista: se cobra solo al terminar.',
        402
      )
    }

    let out: InterviewAnswerOutput
    try {
      out = await (deps.answerWithAi ?? defaultAnswerGenerator)({
        business,
        offeringsSample,
        ficha,
        history,
        message: input.message,
        answersSoFar: answers + 1,
      })
    } catch {
      throw new BusinessInterviewError('AI_ERROR', 'La IA tardó demasiado. Vuelve a enviar tu respuesta.', 502)
    }

    // Nunca se pierde un dato: si la IA deja vacío un tema que ya tenía, se conserva el anterior.
    const merged: Record<string, unknown> = { ...ficha }
    for (const t of INTERVIEW_TOPICS) {
      const v = out.ficha?.[t.key]?.trim()
      if (v) merged[t.key] = v
    }
    ficha = businessFichaSchema.parse({
      ...merged,
      extras: [...ficha.extras, ...(Array.isArray(out.newFacts) ? out.newFacts.map(String) : [])],
      updatedAt: new Date().toISOString(),
    })
    const pending = (Array.isArray(out.pending) ? out.pending.map(String) : []).slice(0, 12)
    const reply = out.reply?.trim() || 'Gracias. Sigamos.'
    const nextHistory: InterviewTurn[] = [
      ...history,
      { role: 'owner' as const, text: input.message },
      { role: 'assistant' as const, text: reply },
    ].slice(-SAVED_TURNS)
    const ready = Boolean(out.ready) || answers + 1 >= MAX_OWNER_ANSWERS

    await save({
      settings: { entrevista: { history: nextHistory, pending, ready, finished: false } },
    })

    return {
      reply,
      completed: false,
      ready,
      pending,
      progress: countCompletedTopics(ficha),
      totalQuestions: INTERVIEW_TOPICS.length,
      answers: answers + 1,
      ficha,
      description: business.description,
      tone: business.tone,
      serviceAreas: business.serviceAreas,
      estrategia: null,
      creditsBalance: business.creditsBalance,
    }
  }

  // ── Terminar: crea descripción, tono y estrategia (1 crédito) ──
  if (countCompletedTopics(ficha) === 0 && ficha.extras.length === 0) {
    throw new BusinessInterviewError('TOO_LONG', 'Contesta al menos una pregunta antes de terminar.', 400)
  }
  const chargeRes = await deps.charge(INTERVIEW_CREDIT_COST)
  if (!chargeRes.ok) throw new BusinessInterviewError('NO_CREDITS', chargeRes.error, chargeRes.status)

  let fin: InterviewFinishOutput
  try {
    fin = await (deps.finishWithAi ?? defaultFinishGenerator)({ business, offeringsSample, ficha })
  } catch {
    await deps.refund()
    throw new BusinessInterviewError(
      'AI_ERROR',
      'No se pudo crear tu estrategia en este momento. Se devolvió tu crédito; tus respuestas siguen guardadas.',
      502
    )
  }

  const parsedStrategy = fin.estrategia
    ? businessStrategySchema.safeParse({ ...fin.estrategia, generatedAt: new Date().toISOString() })
    : null
  const estrategia = parsedStrategy?.success ? parsedStrategy.data : null
  const description = fin.description?.trim() || business.description || ficha.whatWeSell || null
  const tone = fin.tone?.trim() || business.tone || getNiche(business.nicheKey).defaultTone
  const areas = Array.isArray(fin.serviceAreas)
    ? Array.from(new Set(fin.serviceAreas.map((a) => String(a).trim()).filter(Boolean))).slice(0, 50)
    : []
  const serviceAreas = areas.length ? areas : business.serviceAreas

  await save({
    description,
    tone,
    serviceAreas,
    settings: {
      ...(estrategia ? { estrategia } : {}),
      entrevista: { history, pending: [], ready: true, finished: true },
    },
  })

  const updated = await db.business.findUnique({ where: { id: business.id }, select: { creditsBalance: true } })

  return {
    reply: 'Listo: guardé la ficha de tu negocio y tu estrategia de ventas. La vendedora IA ya usa todo lo que me contaste.',
    completed: true,
    ready: true,
    pending: [],
    progress: countCompletedTopics(ficha),
    totalQuestions: INTERVIEW_TOPICS.length,
    answers,
    ficha,
    description,
    tone,
    serviceAreas,
    estrategia,
    creditsBalance: updated?.creditsBalance ?? 0,
  }
}
