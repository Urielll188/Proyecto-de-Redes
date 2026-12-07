import { GoogleGenAI, Type } from '@google/genai'
import { AI_LIMITS, FAST_THINKING, nextAttemptSignal } from '@/lib/ai/time-limit'
import { getNiche } from '@/lib/business/niches'
import { parseOfferingDetails, type OfferingDetails } from '@/lib/catalog/offering-details'
import type { BusinessFicha } from '@/lib/profile/business-profile-schema'

/** Datos mínimos del negocio que necesita la vendedora. */
export interface SalesBusiness {
  name: string
  nicheKey: string
  description: string | null
  tone: string | null
  serviceAreas: string[]
  currency: string
  ficha?: BusinessFicha | null
}

export interface SalesOffering {
  name: string
  type: 'PRODUCT' | 'SERVICE'
  description: string | null
  price: string // ya formateado como texto (Decimal → string)
  compareAtPrice: string | null
  durationMinutes: number | null
  hasPhotos: boolean
  details?: OfferingDetails | unknown | null
}

export interface ChatTurn {
  from: 'cliente' | 'negocio'
  text: string
}

export interface SalesReply {
  /** Texto a enviar al cliente (vacío si se pasa a un humano sin responder) */
  reply: string
  /** Pasar la conversación a una persona del negocio */
  handoff: boolean
  /** Ya se juntaron todos los datos de cierre */
  readyToClose: boolean
  /** Resumen de lo que el cliente quiere y los datos juntados (para el equipo) */
  summary: string
}

export function buildSalesPrompt(business: SalesBusiness, offerings: SalesOffering[], history: ChatTurn[], customerName: string | null): string {
  const niche = getNiche(business.nicheKey)
  const catalog = offerings.length
    ? offerings
        .map((o) => {
          const parts = [`- ${o.name} — ${o.price} ${business.currency}`]
          if (o.compareAtPrice) parts.push(`(precio de referencia en otros lados: ${o.compareAtPrice} ${business.currency})`)
          if (o.durationMinutes) parts.push(`(duración: ${o.durationMinutes} min)`)
          if (o.description) parts.push(`: ${o.description.replace(/\s+/g, ' ').slice(0, 400)}`)

          const details = parseOfferingDetails(o.details)
          const extraLines: string[] = []
          if (details) {
            if (details.condition) extraLines.push(`  Estado: ${details.condition}`)
            if (details.stock !== undefined && details.stock !== null && String(details.stock).trim() !== '') {
              extraLines.push(`  Existencias: ${details.stock}`)
            }
            if (details.audience) extraLines.push(`  Ideal para: ${details.audience}`)
            if (details.facts.length > 0) extraLines.push(`  Datos: ${details.facts.join(' · ')}`)
            if (details.sellingPoints.length > 0) {
              extraLines.push(`  Puntos fuertes: ${details.sellingPoints.join(' · ')}`)
            }
            if (details.delivery) extraLines.push(`  Entrega: ${details.delivery}`)
            if (details.paymentMethods) extraLines.push(`  Pagos: ${details.paymentMethods}`)
            if (details.faq.length > 0) {
              const faqText = details.faq.map((f) => `P: ${f.q} / R: ${f.a}`).join(' | ')
              extraLines.push(`  Preguntas frecuentes: ${faqText}`)
            }
          }

          return extraLines.length > 0 ? `${parts.join(' ')}\n${extraLines.join('\n')}` : parts.join(' ')
        })
        .join('\n')
    : '(El negocio aún no cargó su catálogo: no des precios; ofrece que una persona del equipo le confirme.)'

  const ficha = business.ficha
  const fichaLines: string[] = []
  if (ficha) {
    if (ficha.delivery) fichaLines.push(`Entregas y envíos: ${ficha.delivery}`)
    if (ficha.paymentMethods) fichaLines.push(`Formas de pago: ${ficha.paymentMethods}`)
    if (ficha.schedule) fichaLines.push(`Horario de atención: ${ficha.schedule}`)
    if (ficha.differentiator) fichaLines.push(`Qué nos hace diferentes: ${ficha.differentiator}`)
    if (ficha.policies) fichaLines.push(`Políticas (apartados, cambios, devoluciones): ${ficha.policies}`)
  }
  const fichaBlock = fichaLines.length > 0 ? `\nOPERACIÓN DEL NEGOCIO:\n${fichaLines.join('\n')}\n` : ''

  const chat = history.map((t) => `${t.from === 'cliente' ? 'CLIENTE' : 'NEGOCIO'}: ${t.text}`).join('\n')

  return `Eres la persona que atiende el WhatsApp de "${business.name}" (${niche.name}).
${business.description ? `Sobre el negocio: ${business.description}\n` : ''}Tono: ${business.tone || niche.defaultTone}
${business.serviceAreas.length ? `Zonas que atiende: ${business.serviceAreas.join(', ')}.` : ''}${fichaBlock}
CATÁLOGO (${niche.offeringLabel.plural}) — ÚNICA fuente de verdad sobre lo que se vende y sus precios:
${catalog}

REGLAS:
1. Nunca inventes ${niche.offeringLabel.plural}, precios, promociones, tiempos de entrega, garantías ni datos que no estén arriba. Si te preguntan algo que no está en los datos, no lo inventes: di que lo confirmas y pasa a una persona (handoff=true).
2. Escribe como una persona por WhatsApp: mensajes cortos (máximo 3-4 líneas), en español natural, sin listas largas, máximo 1-2 emojis.
3. No digas que eres una IA salvo que te lo pregunten directamente; si preguntan, di la verdad.
4. Para cerrar necesitas estos datos del cliente: ${niche.closingFields.join(', ')}. Pídelos de uno o dos a la vez, solo cuando el cliente muestre interés.
5. Cuando ya tengas todos los datos, confirma el resumen con el cliente y marca readyToClose=true; dile que el equipo le confirma en breve.
6. handoff=true si: el cliente se queja, pide hablar con una persona, pregunta algo fuera del catálogo que importa para comprar, o hay un problema con un pedido.
7. Nunca pidas contraseñas, datos de tarjeta ni códigos de verificación.
${customerName ? `El cliente se llama ${customerName}.` : ''}

CONVERSACIÓN (la última línea es el mensaje que debes responder):
${chat}

Responde solo con el JSON pedido.`
}

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    reply: { type: Type.STRING, description: 'Mensaje de WhatsApp para el cliente' },
    handoff: { type: Type.BOOLEAN, description: 'Pasar a una persona del negocio' },
    readyToClose: { type: Type.BOOLEAN, description: 'Ya se tienen todos los datos para cerrar' },
    summary: { type: Type.STRING, description: 'Resumen breve para el equipo: qué quiere el cliente y datos juntados' },
  },
  required: ['reply', 'handoff', 'readyToClose', 'summary'],
}

const MODELS = ['gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-flash-latest']

/** Lee la respuesta del modelo y la valida; si viene rota, pasa a un humano. */
export function parseSalesReply(raw: string | null | undefined): SalesReply {
  try {
    const j = JSON.parse(raw ?? '')
    const reply = typeof j.reply === 'string' ? j.reply.trim().slice(0, 1500) : ''
    return {
      reply,
      handoff: Boolean(j.handoff) || !reply,
      readyToClose: Boolean(j.readyToClose),
      summary: typeof j.summary === 'string' ? j.summary.slice(0, 1000) : '',
    }
  } catch {
    return { reply: '', handoff: true, readyToClose: false, summary: 'La IA no pudo generar una respuesta válida.' }
  }
}

export async function generateSalesReply(prompt: string): Promise<SalesReply> {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) throw new Error('CONFIG ERROR: falta GEMINI_API_KEY')
  const ai = new GoogleGenAI({ apiKey })
  let lastError: unknown
  const startedAt = Date.now()
  for (const model of MODELS) {
    const abortSignal = nextAttemptSignal(startedAt, AI_LIMITS.reply)
    if (!abortSignal) break
    try {
      const res = await ai.models.generateContent({
        model,
        contents: prompt,
        config: { responseMimeType: 'application/json', responseSchema: RESPONSE_SCHEMA, temperature: 0.4, thinkingConfig: FAST_THINKING, abortSignal },
      })
      if (res.text) return parseSalesReply(res.text)
    } catch (err) {
      lastError = err
    }
  }
  throw lastError instanceof Error ? lastError : new Error('No se pudo generar la respuesta')
}
