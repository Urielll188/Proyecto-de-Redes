import { Type } from '@google/genai'
import type { PrismaClient } from '@prisma/client'
import { z } from 'zod'
import { generateJsonHedged } from '@/lib/ai/hedged-json'
import { AI_LIMITS } from '@/lib/ai/time-limit'
import { getNiche } from '@/lib/business/niches'
import { parseOfferingDetails } from '@/lib/catalog/offering-details'
import { extractBusinessFicha } from '@/lib/profile/business-profile-schema'
import { bannerTextSchema, type BannerText, type ContentPack, contentPackSchema } from './pack'

/**
 * Crear contenido: el dueño elige productos de su catálogo (o todo el negocio) y, si quiere, una idea.
 * La IA arma un paquete listo para publicar —publicación, estado de WhatsApp, publicación para grupos,
 * guion de video y el texto de la imagen— usando lo que BLITZR ya sabe del negocio.
 * No pregunta nada que ya esté guardado.
 */

export const CONTENT_CREDIT_COST = 1
export const MAX_OFFERINGS = 4

export const createContentInputSchema = z.object({
  offeringIds: z.array(z.string().min(1)).max(MAX_OFFERINGS).default([]),
  idea: z.string().trim().max(400).default(''),
})
export type CreateContentInput = z.input<typeof createContentInputSchema>

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING, description: 'Nombre corto de esta campaña, para encontrarla después' },
    post: {
      type: Type.STRING,
      description: 'Publicación para Facebook e Instagram: gancho en la primera línea, beneficios, precio, cómo pedir. Emojis con moderación.',
    },
    hashtags: { type: Type.ARRAY, items: { type: Type.STRING } },
    status: { type: Type.STRING, description: 'Texto corto para estado de WhatsApp o historia (2 a 4 líneas)' },
    groupPost: {
      type: Type.STRING,
      description: 'Publicación para grupos de compra-venta de Facebook: directa, precio, zona de entrega, "mándame mensaje"',
    },
    video: {
      type: Type.OBJECT,
      properties: {
        hook: { type: Type.STRING, description: 'Frase de los primeros 3 segundos que detiene el scroll' },
        scenes: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              shot: { type: Type.STRING, description: 'Qué grabar con el celular, fácil de hacer' },
              onScreen: { type: Type.STRING, description: 'Texto corto en pantalla' },
              voice: { type: Type.STRING, description: 'Qué decir (o vacío si va sin voz)' },
            },
            required: ['shot', 'onScreen', 'voice'],
          },
        },
        caption: { type: Type.STRING, description: 'Descripción del video para TikTok o Reels' },
      },
      required: ['hook', 'scenes', 'caption'],
    },
    banner: {
      type: Type.OBJECT,
      properties: {
        headline: { type: Type.STRING, description: 'Titular de la imagen: máximo 6 palabras, con gancho' },
        subline: { type: Type.STRING, description: 'Una línea de apoyo: máximo 10 palabras' },
        badge: {
          type: Type.STRING,
          description: 'Etiqueta corta y verdadera (ej. "Entrega en el centro", "Ejemplar único") o vacío si no aplica',
        },
      },
      required: ['headline', 'subline', 'badge'],
    },
  },
  required: ['title', 'post', 'hashtags', 'status', 'groupPost', 'video', 'banner'],
}

export class CreateContentError extends Error {
  constructor(
    public readonly code: 'NOT_FOUND' | 'NO_CREDITS' | 'AI_ERROR' | 'EMPTY',
    message: string,
    public readonly status: number
  ) {
    super(message)
    this.name = 'CreateContentError'
  }
}

interface PromptBusiness {
  name: string
  nicheKey: string
  description: string | null
  tone: string | null
  serviceAreas: string[]
  currency: string
  settings: unknown
}

interface PromptOffering {
  name: string
  price: string
  description: string | null
  details: unknown
}

export function buildContentPrompt(business: PromptBusiness, offerings: PromptOffering[], idea: string): string {
  const ficha = extractBusinessFicha(business.settings)
  const fichaLines = ficha
    ? [
        ficha.targetAudience && `A quién le vende: ${ficha.targetAudience}`,
        ficha.delivery && `Entregas: ${ficha.delivery}`,
        ficha.paymentMethods && `Pagos: ${ficha.paymentMethods}`,
        ficha.differentiator && `Lo que lo hace diferente: ${ficha.differentiator}`,
        ficha.policies && `Políticas: ${ficha.policies}`,
        ...ficha.extras.slice(0, 20),
      ].filter(Boolean)
    : []
  const products = offerings
    .map((o) => {
      const d = parseOfferingDetails(o.details)
      const extra = [d?.condition && `estado: ${d.condition}`, ...(d?.sellingPoints ?? []).slice(0, 4), ...(d?.facts ?? []).slice(0, 4)]
        .filter(Boolean)
        .join('; ')
      return `- ${o.name}: $${o.price} ${business.currency}${o.description ? `. ${o.description.slice(0, 300)}` : ''}${extra ? ` (${extra})` : ''}`
    })
    .join('\n')

  return `Eres el community manager de "${business.name}" (${getNiche(business.nicheKey).name}), un negocio pequeño de México que vende sobre todo por Facebook y WhatsApp.
${business.description ? `Descripción: ${business.description.slice(0, 800)}\n` : ''}${business.serviceAreas.length ? `Zonas: ${business.serviceAreas.join(', ')}\n` : ''}${business.tone ? `Tono de voz: ${business.tone}\n` : ''}${fichaLines.length ? `Datos del negocio:\n${fichaLines.map((l) => `- ${l}`).join('\n')}\n` : ''}
${products ? `PRODUCTOS DE ESTA PUBLICACIÓN:\n${products}` : 'Esta publicación es del negocio en general, no de un producto.'}
${idea ? `IDEA U OCASIÓN DEL DUEÑO: ${idea}` : ''}

Crea un paquete de contenido listo para publicar hoy.
Reglas:
- Usa SOLO precios, entregas y datos que aparecen arriba. Nunca inventes descuentos, envíos gratis ni existencias.
- Español de México, natural, como habla el dueño. Frases cortas. Nada de "¡Descubre!" ni lenguaje de robot.
- Siempre cierra invitando a escribir por mensaje o WhatsApp, sin poner números ni enlaces (el negocio los agrega).
- El guion de video es para grabar con el celular en casa, sin equipo: 3 a 6 tomas, menos de 30 segundos.
- Hashtags: 5 a 10, mezcla de producto y zona.

Responde solo con el JSON pedido.`
}

export interface CreateContentDeps {
  charge: (cost: number) => Promise<{ ok: true } | { ok: false; error: string; status: 401 | 402 }>
  refund: () => Promise<void>
  generate?: (prompt: string) => Promise<string>
}

export async function createContentPack(
  db: PrismaClient,
  params: { businessId: string; userId: string },
  raw: CreateContentInput,
  deps: CreateContentDeps
): Promise<{ id: string; pack: ContentPack; banner: BannerText; imageUrl: string | null }> {
  const input = createContentInputSchema.parse(raw)

  const [business, offerings] = await Promise.all([
    db.business.findUnique({
      where: { id: params.businessId },
      select: { name: true, nicheKey: true, description: true, tone: true, serviceAreas: true, currency: true, settings: true },
    }),
    input.offeringIds.length
      ? db.offering.findMany({
          where: { businessId: params.businessId, id: { in: input.offeringIds } },
          select: { id: true, name: true, price: true, description: true, details: true, imageUrls: true },
        })
      : Promise.resolve([]),
  ])
  if (!business) throw new CreateContentError('NOT_FOUND', 'No se encontró el negocio.', 404)
  if (!offerings.length && !input.idea) {
    throw new CreateContentError('EMPTY', 'Elige al menos un producto o escribe de qué quieres publicar.', 400)
  }
  // Conserva el orden en que el dueño los eligió.
  const ordered = input.offeringIds
    .map((id) => offerings.find((o) => o.id === id))
    .filter((o): o is (typeof offerings)[number] => Boolean(o))

  const charged = await deps.charge(CONTENT_CREDIT_COST)
  if (!charged.ok) throw new CreateContentError('NO_CREDITS', charged.error, charged.status)

  let pack: ContentPack
  try {
    const prompt = buildContentPrompt(
      business,
      ordered.map((o) => ({ name: o.name, price: o.price.toString(), description: o.description, details: o.details })),
      input.idea
    )
    const text = deps.generate
      ? await deps.generate(prompt)
      : await generateJsonHedged({ prompt, schema: RESPONSE_SCHEMA, limits: AI_LIMITS.text, temperature: 0.8, hedgeAfterMs: 8_000 })
    pack = contentPackSchema.parse(JSON.parse(text))
  } catch {
    await deps.refund()
    throw new CreateContentError('AI_ERROR', 'La IA no pudo crear tu contenido en este momento. Se devolvió tu crédito.', 502)
  }

  const banner: BannerText = bannerTextSchema.parse({ ...pack.banner, offeringIds: ordered.map((o) => o.id) })
  const imageUrl = ordered.find((o) => o.imageUrls.length)?.imageUrls[0] ?? null
  const script = [
    `Gancho: ${pack.video.hook}`,
    ...pack.video.scenes.map((s, i) => `${i + 1}. ${s.shot}\n   En pantalla: ${s.onScreen}${s.voice ? `\n   Dices: ${s.voice}` : ''}`),
    `Descripción: ${pack.video.caption}`,
  ].join('\n')

  const saved = await db.contentVault.create({
    data: {
      userId: params.userId,
      businessId: params.businessId,
      topic: pack.title,
      tone: business.tone?.slice(0, 120) || 'Natural',
      instagramCopy: `${pack.post}\n\n${pack.hashtags.join(' ')}`.trim(),
      tiktokScript: script,
      whatsappFicha: pack.status,
      salesAngle: pack.groupPost,
      imageUrl,
      visualPrompt: JSON.stringify({ kind: 'blitzr-pack-v1', banner, video: pack.video }),
    },
    select: { id: true },
  })

  return { id: saved.id, pack, banner, imageUrl }
}
