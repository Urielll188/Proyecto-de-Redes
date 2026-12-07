import { GoogleGenAI, Type } from '@google/genai'
import { AI_LIMITS, FAST_THINKING, nextAttemptSignal, GEMINI_TEXT_MODELS } from '@/lib/ai/time-limit'
import { Prisma, type PrismaClient } from '@prisma/client'
import { z } from 'zod'
import {
  offeringDetailsSchema,
  type OfferingDetails,
} from '@/lib/catalog/offering-details'
import { serializeOffering, type SerializedOffering } from '@/lib/catalog/offerings'
import { getNiche } from '@/lib/business/niches'
import { uploadProductImage } from '@/lib/catalog/product-image-upload'
import { cropToJpeg, parseBox } from './crop'

const MODELS = GEMINI_TEXT_MODELS


export const MAX_ASSISTANT_PHOTOS = 6
export const CREDIT_PER_ANALYZED_PHOTO = 1
export const CREDIT_PER_ASSISTANT_REPLY = 1

export class ProductAssistantError extends Error {
  constructor(
    public readonly code: 'NOT_FOUND' | 'NO_CREDITS' | 'AI_ERROR' | 'INVALID_INPUT',
    message: string,
    public readonly status: number
  ) {
    super(message)
    this.name = 'ProductAssistantError'
  }
}

export const photoInputSchema = z.object({
  imageUrl: z
    .string()
    .trim()
    .url('URL de foto inválida')
    .refine((u) => u.startsWith('http://') || u.startsWith('https://'), 'Solo URLs http/https'),
  base64: z.string().min(20, 'Falta el contenido de la foto').max(8_000_000),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
})

export const analyzePhotosInputSchema = z.object({
  photos: z
    .array(photoInputSchema)
    .min(1, 'Sube al menos una foto para analizar.')
    .max(MAX_ASSISTANT_PHOTOS, `Puedes analizar máximo ${MAX_ASSISTANT_PHOTOS} fotos a la vez.`),
  ownerNote: z.string().trim().max(500).optional().nullable(),
})

export const assistantItemDraftSchema = z.object({
  tempId: z.string().trim().min(1).max(80),
  selected: z.boolean().default(true),
  type: z.enum(['PRODUCT', 'SERVICE']).default('PRODUCT'),
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(2000).default(''),
  imageUrls: z.array(z.string().url()).max(10).default([]),
  suggestedPrice: z.number().min(0).max(999_999_999).nullable().default(null),
  confirmedPrice: z.number().min(0).max(999_999_999).nullable().default(null),
  priceConfirmed: z.boolean().default(false),
  details: offeringDetailsSchema.default({
    facts: [],
    audience: null,
    sellingPoints: [],
    faq: [],
    condition: null,
    stock: null,
    delivery: null,
    paymentMethods: null,
  }),
})

export const commonProductInfoSchema = z.object({
  delivery: z.string().trim().max(300).optional().nullable(),
  paymentMethods: z.string().trim().max(300).optional().nullable(),
  defaultCondition: z.string().trim().max(80).optional().nullable(),
  defaultStock: z.union([z.number().int().min(0), z.string().trim().max(80), z.null()]).optional(),
})

export const assistantChatTurnSchema = z.object({
  role: z.enum(['owner', 'assistant']),
  text: z.string().trim().min(1).max(2000),
})

export const assistantChatInputSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, 'Escribe tu respuesta para el asistente.')
    .max(1500),
  items: z.array(assistantItemDraftSchema).min(1).max(40),
  commonInfo: commonProductInfoSchema.optional().default({}),
  history: z.array(assistantChatTurnSchema).max(30).optional().default([]),
})

export const saveAssistantItemSchema = z.object({
  type: z.enum(['PRODUCT', 'SERVICE']).default('PRODUCT'),
  name: z.string().trim().min(2, 'Cada artículo necesita un nombre de al menos 2 caracteres.').max(120),
  description: z.string().trim().max(2000).optional().nullable(),
  price: z.number().finite().min(0, 'El precio no puede ser negativo.').max(999_999_999),
  priceConfirmed: z.literal(true, {
    error: 'Debes confirmar el precio antes de guardar el artículo.',
  }),
  imageUrls: z.array(z.string().url()).max(10).default([]),
  details: offeringDetailsSchema,
})

export const saveAssistantOfferingsInputSchema = z.object({
  items: z
    .array(saveAssistantItemSchema)
    .min(1, 'Selecciona al menos un artículo para guardar en tu catálogo.')
    .max(40),
})

export type AnalyzePhotosInput = z.input<typeof analyzePhotosInputSchema>
export type AssistantItemDraft = z.infer<typeof assistantItemDraftSchema>
export type CommonProductInfo = z.infer<typeof commonProductInfoSchema>
export type AssistantChatTurn = z.infer<typeof assistantChatTurnSchema>
export type AssistantChatInput = z.input<typeof assistantChatInputSchema>
export type SaveAssistantOfferingsInput = z.input<typeof saveAssistantOfferingsInputSchema>

export interface VisionAnalysisOutput {
  items: Array<{
    photoIndex: number
    type: 'PRODUCT' | 'SERVICE'
    name: string
    description: string
    suggestedPrice: number | null
    audience: string | null
    sellingPoints: string[]
    facts: string[]
    faq: Array<{ q: string; a: string }>
    condition: string | null
    stock: number | string | null
    box_2d?: number[] | null
  }>
  firstQuestion: string
  missingFields: string[]
}

export interface AssistantChatAiOutput {
  reply: string
  readyToSave: boolean
  missingFields: string[]
  commonUpdates?: {
    delivery?: string | null
    paymentMethods?: string | null
    defaultCondition?: string | null
    defaultStock?: number | string | null
  }
  itemUpdates?: Array<{
    tempId: string
    name?: string
    description?: string
    confirmedPrice?: number | null
    condition?: string | null
    stock?: number | string | null
    factsAppend?: string[]
    faqAppend?: Array<{ q: string; a: string }>
  }>
}

const VISION_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          photoIndex: { type: Type.INTEGER, description: 'Índice (base 0) de la foto donde aparece este artículo' },
          type: { type: Type.STRING, description: 'PRODUCT o SERVICE' },
          name: { type: Type.STRING, description: 'Nombre claro del artículo (en libros: Título — Autor si se ve)' },
          description: { type: Type.STRING, description: 'Descripción vendedora breve en español sencillo' },
          suggestedPrice: { type: Type.NUMBER, description: 'Precio sugerido estimado en la moneda del negocio, o 0 si no es posible estimar' },
          audience: { type: Type.STRING, description: 'Para quién es ideal este artículo' },
          sellingPoints: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'Puntos fuertes del producto' },
          facts: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'Datos concretos visibles (en libros: autor, editorial, edición, tapa, idioma, estado; en otros: marca, modelo, material, medidas)' },
          faq: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                q: { type: Type.STRING },
                a: { type: Type.STRING },
              },
              required: ['q', 'a'],
            },
          },
          condition: { type: Type.STRING, description: 'Estado visible si se aprecia (Nuevo, Usado, etc.) o vacío' },
          stock: { type: Type.STRING, description: 'Existencias visibles si se notan o vacío' },
          box_2d: {
            type: Type.ARRAY,
            items: { type: Type.INTEGER },
            description: 'Recuadro del artículo dentro de su foto: [ymin, xmin, ymax, xmax] en escala 0 a 1000. Que encierre solo ese artículo completo.',
          },
        },
        required: ['photoIndex', 'type', 'name', 'description', 'suggestedPrice', 'audience', 'sellingPoints', 'facts', 'faq'],
      },
    },
    firstQuestion: {
      type: Type.STRING,
      description: 'Pregunta breve y clara en español para pedir de una sola vez lo que aplica a todos (entrega/envío, formas de pago, estado, existencias y precios)',
    },
    missingFields: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Lista corta de datos que faltan confirmar (ej. precio, existencias, estado, entrega, formas de pago)',
    },
  },
  required: ['items', 'firstQuestion', 'missingFields'],
}

const CHAT_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    reply: { type: Type.STRING, description: 'Respuesta corta en español sencillo; pregunta solo lo que todavía falte' },
    readyToSave: { type: Type.BOOLEAN, description: 'true cuando ya se cubrió precio, existencias, estado, entrega y formas de pago' },
    missingFields: { type: Type.ARRAY, items: { type: Type.STRING } },
    commonUpdates: {
      type: Type.OBJECT,
      properties: {
        delivery: { type: Type.STRING },
        paymentMethods: { type: Type.STRING },
        defaultCondition: { type: Type.STRING },
        defaultStock: { type: Type.STRING },
      },
    },
    itemUpdates: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          tempId: { type: Type.STRING },
          name: { type: Type.STRING },
          description: { type: Type.STRING },
          confirmedPrice: { type: Type.NUMBER },
          condition: { type: Type.STRING },
          stock: { type: Type.STRING },
          factsAppend: { type: Type.ARRAY, items: { type: Type.STRING } },
          faqAppend: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: { q: { type: Type.STRING }, a: { type: Type.STRING } },
              required: ['q', 'a'],
            },
          },
        },
        required: ['tempId'],
      },
    },
  },
  required: ['reply', 'readyToSave', 'missingFields'],
}

async function defaultVisionAnalyzer(params: {
  business: { name: string; nicheKey: string; currency: string; description: string | null }
  photos: Array<{ base64: string; mimeType: 'image/jpeg' | 'image/png' | 'image/webp' }>
  ownerNote: string | null
}): Promise<VisionAnalysisOutput> {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) throw new Error('Falta GEMINI_API_KEY')

  const niche = getNiche(params.business.nicheKey)
  const ai = new GoogleGenAI({ apiKey })

  const instruction = `Eres un asistente experto en armar catálogos de ventas para "${params.business.name}" (${niche.name}, moneda ${params.business.currency}).
${params.business.description ? `Sobre el negocio: ${params.business.description}\n` : ''}${params.ownerNote ? `Nota del dueño: ${params.ownerNote}\n` : ''}
TAREA:
1. Analiza las ${params.photos.length} foto(s) adjuntas y detecta CADA artículo distinto que se vea (si en una sola foto hay 12 libros, devuelve 12 elementos separados, uno por cada libro legible).
2. Si son libros: extrae en "facts" el título, autor, editorial, edición, idioma y estado físico si se alcanza a ver. Si son otros productos, extrae marca, modelo, material, medidas o presentación visible.
3. No inventes datos que no se vean en la foto. Si algo no se distingue, déjalo vacío para preguntarlo después.
4. Para cada artículo redacta: nombre claro, descripción vendedora en español sencillo, para quién es ("audience"), puntos fuertes ("sellingPoints"), 1-2 preguntas frecuentes útiles basadas solo en lo visible ("faq"), y un precio sugerido orientativo en ${params.business.currency} ("suggestedPrice", o 0 si no puedes estimar).
5. En "box_2d" da el recuadro de cada artículo dentro de su foto ([ymin, xmin, ymax, xmax], de 0 a 1000), ajustado a ese artículo y sin incluir los de al lado.
6. En "firstQuestion", escribe una pregunta corta y amigable pidiendo lo mínimo que falta para poder vender: precio confirmado, existencias, estado (nuevo o usado), entrega o envío y formas de pago. Pregunta las cosas que aplican a todos los artículos UNA SOLA VEZ.

Responde solo con el JSON pedido.`

  const parts = [
    { text: instruction },
    ...params.photos.map((photo) => ({
      inlineData: {
        data: photo.base64,
        mimeType: photo.mimeType,
      },
    })),
  ]

  let lastError: unknown
  const startedAt = Date.now()
  for (const model of MODELS) {
    const abortSignal = nextAttemptSignal(startedAt, AI_LIMITS.vision)
    if (!abortSignal) break
    try {
      const res = await ai.models.generateContent({
        model,
        contents: [{ role: 'user', parts }],
        config: {
          responseMimeType: 'application/json',
          responseSchema: VISION_RESPONSE_SCHEMA,
          temperature: 0.3,
          thinkingConfig: FAST_THINKING,
          abortSignal,
        },
      })
      if (res.text) {
        const parsed = JSON.parse(res.text) as VisionAnalysisOutput
        if (Array.isArray(parsed.items)) return parsed
      }
    } catch (err) {
      lastError = err
    }
  }
  throw lastError instanceof Error ? lastError : new Error('No se pudieron analizar las fotos.')
}

async function defaultChatGenerator(params: {
  business: { name: string; currency: string }
  items: AssistantItemDraft[]
  commonInfo: CommonProductInfo
  history: AssistantChatTurn[]
  message: string
}): Promise<AssistantChatAiOutput> {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) throw new Error('Falta GEMINI_API_KEY')

  const ai = new GoogleGenAI({ apiKey })

  const compactItems = params.items.map((item) => ({
    tempId: item.tempId,
    name: item.name,
    suggestedPrice: item.suggestedPrice,
    confirmedPrice: item.confirmedPrice,
    priceConfirmed: item.priceConfirmed,
    condition: item.details.condition ?? null,
    stock: item.details.stock ?? null,
    delivery: item.details.delivery ?? null,
    paymentMethods: item.details.paymentMethods ?? null,
  }))

  const chatLog = [
    ...params.history,
    { role: 'owner' as const, text: params.message },
  ]
    .map((t) => `${t.role === 'owner' ? 'DUEÑO' : 'ASISTENTE'}: ${t.text}`)
    .join('\n')

  const prompt = `Eres un asistente de catálogo para "${params.business.name}" (moneda ${params.business.currency}).
Ayudas al dueño en una charla corta a completar lo mínimo indispensable para vender sus artículos:
- Precio confirmado (nunca asumas el precio sugerido si el dueño no lo aceptó o indicó)
- Existencias (stock)
- Estado (nuevo o usado)
- Entrega o envío
- Formas de pago

REGLAS:
1. Pregunta las cosas que aplican a todos los artículos UNA SOLA VEZ (guárdalas en commonUpdates).
2. Si el dueño dice un precio concreto para todos o para ciertos artículos, pon ese número en itemUpdates[].confirmedPrice.
3. Si el dueño responde entrega, formas de pago, estado general o existencias generales, guárdalo en commonUpdates.
4. No vuelvas a preguntar datos que ya están llenos en commonInfo o en los artículos.
5. Cuando ya tengas lo mínimo (o el dueño diga que prefiere ajustar precios en la lista), marca readyToSave=true y avísale brevemente que ya puede revisar, confirmar precios y guardar los artículos que palomee.

ESTADO ACTUAL DE ARTÍCULOS:
${JSON.stringify(compactItems)}

DATOS GENERALES ACTUALES:
${JSON.stringify(params.commonInfo)}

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
          responseSchema: CHAT_RESPONSE_SCHEMA,
          temperature: 0.3,
          thinkingConfig: FAST_THINKING,
          abortSignal,
        },
      })
      if (res.text) {
        return JSON.parse(res.text) as AssistantChatAiOutput
      }
    } catch (err) {
      lastError = err
    }
  }
  throw lastError instanceof Error ? lastError : new Error('El asistente no pudo responder.')
}

export interface AssistantChargeDeps {
  charge: (cost: number) => Promise<{ ok: true } | { ok: false; error: string; status: 401 | 402 }>
  refund: () => Promise<void>
}

export function computeMissingFields(
  items: AssistantItemDraft[],
  commonInfo: CommonProductInfo
): string[] {
  const missing: string[] = []
  const selected = items.filter((i) => i.selected)
  const pool = selected.length > 0 ? selected : items

  if (pool.some((i) => !i.priceConfirmed || i.confirmedPrice === null)) {
    missing.push('precio confirmado')
  }
  if (
    pool.some(
      (i) =>
        (i.details.stock === undefined || i.details.stock === null || String(i.details.stock).trim() === '') &&
        (commonInfo.defaultStock === undefined ||
          commonInfo.defaultStock === null ||
          String(commonInfo.defaultStock).trim() === '')
    )
  ) {
    missing.push('existencias')
  }
  if (pool.some((i) => !i.details.condition && !commonInfo.defaultCondition)) {
    missing.push('estado (nuevo o usado)')
  }
  if (pool.some((i) => !i.details.delivery && !commonInfo.delivery)) {
    missing.push('entrega o envío')
  }
  if (pool.some((i) => !i.details.paymentMethods && !commonInfo.paymentMethods)) {
    missing.push('formas de pago')
  }
  return missing
}

export async function analyzeProductPhotos(
  db: PrismaClient,
  businessId: string,
  raw: AnalyzePhotosInput,
  deps: AssistantChargeDeps & {
    analyzeWithAi?: typeof defaultVisionAnalyzer
    /** Recorta un artículo y devuelve la URL pública (inyectable en pruebas). */
    cropAndUpload?: (photoBase64: string, box: [number, number, number, number]) => Promise<string>
  }
): Promise<{
  items: AssistantItemDraft[]
  firstQuestion: string
  missingFields: string[]
  creditsBalance: number
}> {
  const input = analyzePhotosInputSchema.parse(raw)

  const business = await db.business.findUnique({
    where: { id: businessId },
    select: { id: true, name: true, nicheKey: true, currency: true, description: true },
  })
  if (!business) {
    throw new ProductAssistantError('NOT_FOUND', 'No se encontró el negocio activo.', 404)
  }

  const cost = input.photos.length * CREDIT_PER_ANALYZED_PHOTO
  const chargeRes = await deps.charge(cost)
  if (!chargeRes.ok) {
    throw new ProductAssistantError('NO_CREDITS', chargeRes.error, chargeRes.status)
  }

  let aiOut: VisionAnalysisOutput
  try {
    const analyzer = deps.analyzeWithAi ?? defaultVisionAnalyzer
    aiOut = await analyzer({
      business,
      photos: input.photos.map((p) => ({ base64: p.base64, mimeType: p.mimeType })),
      ownerNote: input.ownerNote ?? null,
    })
  } catch {
    await deps.refund()
    throw new ProductAssistantError(
      'AI_ERROR',
      'No pudimos analizar las fotos en este momento. Se devolvieron tus créditos.',
      502
    )
  }

  const items: AssistantItemDraft[] = (aiOut.items || []).slice(0, 40).map((rawItem, idx) => {
    const safePhotoIdx =
      Number.isInteger(rawItem.photoIndex) &&
      rawItem.photoIndex >= 0 &&
      rawItem.photoIndex < input.photos.length
        ? rawItem.photoIndex
        : 0

    const suggestedPrice =
      typeof rawItem.suggestedPrice === 'number' &&
      Number.isFinite(rawItem.suggestedPrice) &&
      rawItem.suggestedPrice > 0
        ? Math.round(rawItem.suggestedPrice * 100) / 100
        : null

    const details: OfferingDetails = offeringDetailsSchema.parse({
      facts: Array.isArray(rawItem.facts) ? rawItem.facts.filter(Boolean).slice(0, 30) : [],
      audience: rawItem.audience?.trim() || null,
      sellingPoints: Array.isArray(rawItem.sellingPoints)
        ? rawItem.sellingPoints.filter(Boolean).slice(0, 15)
        : [],
      faq: Array.isArray(rawItem.faq)
        ? rawItem.faq.filter((f) => f && f.q?.trim() && f.a?.trim()).slice(0, 20)
        : [],
      condition: rawItem.condition?.trim() || null,
      stock:
        rawItem.stock !== undefined && rawItem.stock !== null && String(rawItem.stock).trim() !== ''
          ? rawItem.stock
          : null,
      delivery: null,
      paymentMethods: null,
    })

    return {
      tempId: `draft-${idx + 1}`,
      selected: true,
      type: rawItem.type === 'SERVICE' ? 'SERVICE' : 'PRODUCT',
      name: (rawItem.name || `Artículo ${idx + 1}`).trim().slice(0, 120),
      description: (rawItem.description || '').trim().slice(0, 2000),
      imageUrls: [input.photos[safePhotoIdx].imageUrl],
      suggestedPrice,
      confirmedPrice: null,
      priceConfirmed: false,
      details,
    }
  })

  // Cada artículo con su propia foto: se recorta de la foto original con el recuadro que dio la IA.
  // La foto completa queda como segunda imagen. Si el recorte falla, se queda solo la completa.
  const cropAndUpload =
    deps.cropAndUpload ??
    (async (photoBase64: string, box: [number, number, number, number]) => {
      const buffer = await cropToJpeg(Buffer.from(photoBase64, 'base64'), box)
      const uploaded = await uploadProductImage({ businessId, buffer, declaredMimeType: 'image/jpeg' })
      return uploaded.url
    })
  const rawItems = (aiOut.items || []).slice(0, 40)
  await Promise.all(
    items.map(async (item, idx) => {
      const raw = rawItems[idx]
      const box = parseBox(raw?.box_2d)
      if (!box) return
      const photoIdx = Number.isInteger(raw.photoIndex) && raw.photoIndex >= 0 && raw.photoIndex < input.photos.length ? raw.photoIndex : 0
      try {
        const url = await cropAndUpload(input.photos[photoIdx].base64, box)
        item.imageUrls = [url, ...item.imageUrls.filter((u) => u !== url)].slice(0, 10)
      } catch (err) {
        console.warn('[product-assistant] no se pudo recortar la foto del artículo', err)
      }
    })
  )

  const missingFields = computeMissingFields(items, {})
  const firstQuestion =
    aiOut.firstQuestion?.trim() ||
    'Para terminar estas fichas, cuéntame de una sola vez: ¿son nuevos o usados?, ¿cuántas piezas tienes?, ¿cómo entregas o envías?, ¿qué formas de pago aceptas? y ¿qué precio quieres confirmar?'

  const updatedBusiness = await db.business.findUnique({
    where: { id: businessId },
    select: { creditsBalance: true },
  })

  return {
    items,
    firstQuestion,
    missingFields,
    creditsBalance: updatedBusiness?.creditsBalance ?? 0,
  }
}

export async function continueProductAssistantChat(
  db: PrismaClient,
  businessId: string,
  raw: AssistantChatInput,
  deps: AssistantChargeDeps & {
    chatWithAi?: typeof defaultChatGenerator
  }
): Promise<{
  reply: string
  readyToSave: boolean
  missingFields: string[]
  items: AssistantItemDraft[]
  commonInfo: CommonProductInfo
  creditsBalance: number
}> {
  const input = assistantChatInputSchema.parse(raw)

  const business = await db.business.findUnique({
    where: { id: businessId },
    select: { id: true, name: true, currency: true },
  })
  if (!business) {
    throw new ProductAssistantError('NOT_FOUND', 'No se encontró el negocio activo.', 404)
  }

  const chargeRes = await deps.charge(CREDIT_PER_ASSISTANT_REPLY)
  if (!chargeRes.ok) {
    throw new ProductAssistantError('NO_CREDITS', chargeRes.error, chargeRes.status)
  }

  let aiOut: AssistantChatAiOutput
  try {
    const generator = deps.chatWithAi ?? defaultChatGenerator
    aiOut = await generator({
      business,
      items: input.items,
      commonInfo: input.commonInfo,
      history: input.history,
      message: input.message,
    })
  } catch {
    await deps.refund()
    throw new ProductAssistantError(
      'AI_ERROR',
      'El asistente no pudo responder en este momento. Se devolvió tu crédito.',
      502
    )
  }

  const nextCommon: CommonProductInfo = {
    delivery: aiOut.commonUpdates?.delivery?.trim() || input.commonInfo.delivery || null,
    paymentMethods:
      aiOut.commonUpdates?.paymentMethods?.trim() || input.commonInfo.paymentMethods || null,
    defaultCondition:
      aiOut.commonUpdates?.defaultCondition?.trim() || input.commonInfo.defaultCondition || null,
    defaultStock:
      aiOut.commonUpdates?.defaultStock !== undefined &&
      aiOut.commonUpdates?.defaultStock !== null &&
      String(aiOut.commonUpdates.defaultStock).trim() !== ''
        ? aiOut.commonUpdates.defaultStock
        : input.commonInfo.defaultStock ?? null,
  }

  const updateMap = new Map(
    (aiOut.itemUpdates ?? []).map((u) => [u.tempId, u])
  )

  const nextItems: AssistantItemDraft[] = input.items.map((item) => {
    const patch = updateMap.get(item.tempId)
    const nextFacts = [
      ...item.details.facts,
      ...(patch?.factsAppend?.filter(Boolean) ?? []),
    ].slice(0, 30)
    const nextFaq = [
      ...item.details.faq,
      ...(patch?.faqAppend?.filter((f) => f.q?.trim() && f.a?.trim()) ?? []),
    ].slice(0, 20)

    const hasExplicitPrice =
      typeof patch?.confirmedPrice === 'number' &&
      Number.isFinite(patch.confirmedPrice) &&
      patch.confirmedPrice >= 0

    return {
      ...item,
      name: patch?.name?.trim() ? patch.name.trim().slice(0, 120) : item.name,
      description: patch?.description?.trim()
        ? patch.description.trim().slice(0, 2000)
        : item.description,
      confirmedPrice: hasExplicitPrice ? patch!.confirmedPrice! : item.confirmedPrice,
      priceConfirmed: hasExplicitPrice ? true : item.priceConfirmed,
      details: offeringDetailsSchema.parse({
        ...item.details,
        facts: Array.from(new Set(nextFacts)),
        faq: nextFaq,
        condition:
          patch?.condition?.trim() ||
          item.details.condition ||
          nextCommon.defaultCondition ||
          null,
        stock:
          patch?.stock !== undefined && patch?.stock !== null && String(patch.stock).trim() !== ''
            ? patch.stock
            : item.details.stock ?? nextCommon.defaultStock ?? null,
        delivery: item.details.delivery || nextCommon.delivery || null,
        paymentMethods: item.details.paymentMethods || nextCommon.paymentMethods || null,
      }),
    }
  })

  const missingFields = computeMissingFields(nextItems, nextCommon)
  const readyToSave = aiOut.readyToSave || missingFields.length === 0

  const updatedBusiness = await db.business.findUnique({
    where: { id: businessId },
    select: { creditsBalance: true },
  })

  return {
    reply: aiOut.reply?.trim() || 'Listo, actualicé los datos. Ya puedes revisar y guardar tus artículos.',
    readyToSave,
    missingFields,
    items: nextItems,
    commonInfo: nextCommon,
    creditsBalance: updatedBusiness?.creditsBalance ?? 0,
  }
}

export async function saveAssistantOfferings(
  db: PrismaClient,
  businessId: string,
  raw: SaveAssistantOfferingsInput
): Promise<SerializedOffering[]> {
  const input = saveAssistantOfferingsInputSchema.parse(raw)

  const created = await db.$transaction(
    input.items.map((item) =>
      db.offering.create({
        data: {
          businessId,
          type: item.type,
          name: item.name,
          description: item.description || null,
          price: item.price,
          imageUrls: item.imageUrls,
          details: item.details as Prisma.InputJsonValue,
          isActive: true,
        },
      })
    )
  )

  return created.map(serializeOffering)
}
