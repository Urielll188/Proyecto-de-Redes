import { GoogleGenAI, Type } from '@google/genai'
import { AI_LIMITS, FAST_THINKING, nextAttemptSignal, GEMINI_TEXT_MODELS } from '@/lib/ai/time-limit'
import { z } from 'zod'

/** Lo que la IA necesita saber del negocio para decidir a quién buscar. */
export interface PlanBusiness {
  name: string
  description: string | null
  serviceAreas: string[]
  settings: unknown
}

export interface PlanOffering {
  name: string
  type: 'PRODUCT' | 'SERVICE'
  description: string | null
  price: string
  details: unknown
}

const text = (max: number) => z.string().trim().min(1).max(max)

/** Plan de cacería guardado en Business.settings.cazador.plan */
export const huntPlanSchema = z.object({
  buyer: z.enum(['personas', 'negocios', 'ambos']),
  summary: text(400),
  /** Negocios que se pueden buscar en el registro del INEGI. */
  businesses: z.array(z.object({ query: text(40), why: text(200), message: text(500) })).max(6),
  /** Lugares donde están las personas que compran (escuelas, oficinas…), también buscables en el INEGI. */
  places: z.array(z.object({ query: text(40), why: text(200) })).max(5),
  facebookGroups: z.array(text(60)).max(8),
  postIdeas: z.array(text(300)).max(5),
  hashtags: z.array(text(40)).max(10),
  missing: z.array(text(200)).max(5),
  createdAt: z.string(),
})

export type HuntPlan = z.infer<typeof huntPlanSchema>

export function readHuntPlan(settings: unknown): HuntPlan | null {
  const cazador = settings && typeof settings === 'object' && 'cazador' in settings ? (settings as { cazador: unknown }).cazador : null
  const plan = cazador && typeof cazador === 'object' && 'plan' in cazador ? (cazador as { plan: unknown }).plan : null
  const parsed = huntPlanSchema.safeParse(plan)
  return parsed.success ? parsed.data : null
}

/** Sin descripción ni productos la IA no sabe qué buscar: mejor pedir los datos que inventar. */
export function hasEnoughContext(business: PlanBusiness, offerings: PlanOffering[]): boolean {
  return (business.description?.trim().length ?? 0) >= 30 || offerings.length > 0
}

const clip = (value: unknown, max: number) => {
  const s = typeof value === 'string' ? value : value == null ? '' : JSON.stringify(value)
  return s.replace(/\s+/g, ' ').slice(0, max)
}

export function buildHuntPrompt(business: PlanBusiness, offerings: PlanOffering[]): string {
  const settings = business.settings && typeof business.settings === 'object' ? (business.settings as Record<string, unknown>) : {}
  const products = offerings
    .slice(0, 40)
    .map((o) => `- ${o.name} (${o.type === 'SERVICE' ? 'servicio' : 'producto'}, $${o.price})${o.description ? `: ${clip(o.description, 250)}` : ''}${o.details ? ` | datos: ${clip(o.details, 250)}` : ''}`)
    .join('\n')
  return `Eres estratega de ventas para pequeños negocios en México. Decide A QUIÉN le vende este negocio y DÓNDE encontrarlos.

NEGOCIO: ${business.name}
${business.description ? `Descripción: ${clip(business.description, 1200)}` : 'Sin descripción.'}
${business.serviceAreas.length ? `Zonas: ${business.serviceAreas.join(', ')}` : 'Zona: no indicada.'}
${settings.ficha ? `Ficha: ${clip(settings.ficha, 1500)}` : ''}
PRODUCTOS O SERVICIOS:
${products || 'Ninguno cargado.'}

Reglas:
- "buyer": "personas" si sus clientes son consumidores finales, "negocios" si le vende a empresas, "ambos" si aplica a los dos.
- "businesses": si vende a negocios, los que le pueden comprar (revendedores, negocios que usan el producto, mayoreo). Si vende a personas, negocios ALIADOS que le ayudan a llegar a ellas: que pueden revender a consignación, tener un exhibidor, recomendarlo o hacer una promoción juntos (ej. para libros: cafetería, papelería cerca de escuelas); el "message" propone esa alianza, no una venta. Máximo 4 si vende a personas. "query" son 1 a 3 palabras simples como aparecen en el directorio de negocios del INEGI (ej. "papelería", "escuela primaria", "cafetería"), sin la zona. "message" es el primer WhatsApp para ese tipo de negocio: corto, amable, concreto, empieza con "Hola, {nombre}." y dice qué se ofrece y por qué les conviene. No pongas enlaces.
- "places": lugares donde se juntan las personas que compran (ej. "universidad", "escuela secundaria", "gimnasio"), para ir en persona, pegar carteles o buscar alianzas. Mismas reglas de "query".
- "facebookGroups": palabras para buscar grupos de Facebook donde están los compradores (compra-venta de la zona, intereses).
- "postIdeas": publicaciones listas para Marketplace, grupos o estados de WhatsApp, que inviten a escribir por WhatsApp. No pongas números de teléfono, enlaces ni marcadores como [Tu número]: el negocio agrega su contacto.
- "missing": qué datos le faltan al negocio para vender mejor (precios, zona, entregas, fotos...). Lista vacía si no falta nada.
- No inventes datos del negocio. Escribe en español de México, claro y sin tecnicismos.`
}

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    buyer: { type: Type.STRING, enum: ['personas', 'negocios', 'ambos'] },
    summary: { type: Type.STRING, description: 'En 1 o 2 frases: quién compra y la mejor forma de llegarle' },
    businesses: {
      type: Type.ARRAY,
      items: { type: Type.OBJECT, properties: { query: { type: Type.STRING }, why: { type: Type.STRING }, message: { type: Type.STRING } }, required: ['query', 'why', 'message'] },
    },
    places: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { query: { type: Type.STRING }, why: { type: Type.STRING } }, required: ['query', 'why'] } },
    facebookGroups: { type: Type.ARRAY, items: { type: Type.STRING } },
    postIdeas: { type: Type.ARRAY, items: { type: Type.STRING } },
    hashtags: { type: Type.ARRAY, items: { type: Type.STRING } },
    missing: { type: Type.ARRAY, items: { type: Type.STRING } },
  },
  required: ['buyer', 'summary', 'businesses', 'places', 'facebookGroups', 'postIdeas', 'hashtags', 'missing'],
}

/** Valida la respuesta del modelo recortando lo que sobre; lanza error si viene rota. */
export function parseHuntPlan(raw: string, now = new Date()): HuntPlan {
  const j = JSON.parse(raw)
  const list = (v: unknown, n: number): unknown[] => (Array.isArray(v) ? v.slice(0, n) : [])
  const fit = (s: unknown, n: number) => (typeof s === 'string' ? s.trim().slice(0, n) : s)
  const obj = (v: unknown) => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {})
  const words = (v: unknown, n: number, max: number) => list(v, n).map((s) => fit(s, max)).filter((s) => typeof s === 'string' && s.length > 0)
  return huntPlanSchema.parse({
    buyer: j.buyer,
    summary: fit(j.summary, 400),
    businesses: list(j.businesses, 6).map(obj).map((b) => ({ query: fit(b.query, 40), why: fit(b.why, 200), message: fit(b.message, 500) })),
    places: list(j.places, 5).map(obj).map((p) => ({ query: fit(p.query, 40), why: fit(p.why, 200) })),
    facebookGroups: words(j.facebookGroups, 8, 60),
    postIdeas: words(j.postIdeas, 5, 300),
    hashtags: words(j.hashtags, 10, 40).map((h) => `#${String(h).split(/\s+/)[0].replace(/^#+/, '')}`).filter((h) => h.length > 1),
    missing: words(j.missing, 5, 200),
    createdAt: now.toISOString(),
  })
}

const MODELS = GEMINI_TEXT_MODELS

export type PlanGenerator = (prompt: string) => Promise<string>

export const geminiPlanGenerator: PlanGenerator = async (prompt) => {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) throw new Error('CONFIG ERROR: falta GEMINI_API_KEY')
  const ai = new GoogleGenAI({ apiKey })
  let lastError: unknown
  const startedAt = Date.now()
  for (const model of MODELS) {
    const abortSignal = nextAttemptSignal(startedAt, AI_LIMITS.text)
    if (!abortSignal) break
    try {
      const res = await ai.models.generateContent({
        model,
        contents: prompt,
        config: { responseMimeType: 'application/json', responseSchema: RESPONSE_SCHEMA, temperature: 0.5, thinkingConfig: FAST_THINKING, abortSignal },
      })
      if (res.text) return res.text
    } catch (err) {
      lastError = err
    }
  }
  throw lastError instanceof Error ? lastError : new Error('No se pudo generar el plan')
}
