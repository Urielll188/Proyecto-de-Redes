import type { OfferingType, PrismaClient } from '@prisma/client'
import { parseOfferingDetails } from './offering-details'

export interface PublicStoreOffering {
  id: string
  type: OfferingType
  name: string
  description: string | null
  price: number
  compareAtPrice: number | null
  durationMinutes: number | null
  imageUrls: string[]
  condition: string | null
  stock: string | null
  facts: string[]
  sellingPoints: string[]
  whatsappUrl: string | null
}

export interface PublicStoreData {
  slug: string
  name: string
  description: string | null
  currency: string
  serviceAreas: string[]
  connectedWhatsappPhone: string | null
  ogImages: string[]
  offerings: PublicStoreOffering[]
}

export function normalizeWhatsappDigits(phone: string | null | undefined): string | null {
  if (!phone) return null
  const digits = phone.replace(/\D/g, '')
  return digits.length >= 10 && digits.length <= 15 ? digits : null
}

export function buildWhatsappOrderUrl(
  connectedPhone: string | null | undefined,
  productName: string
): string | null {
  const digits = normalizeWhatsappDigits(connectedPhone)
  if (!digits) return null
  const text = `Hola, me interesa ${productName}`
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`
}

export interface StoreShareTemplate {
  channel: string
  title: string
  text: string
}

export function buildStoreShareTemplates(params: {
  businessName: string
  storeUrl: string
  sampleProducts?: string[]
}): StoreShareTemplate[] {
  const { businessName, storeUrl, sampleProducts = [] } = params
  const sampleLine =
    sampleProducts.length > 0
      ? `Entre lo disponible: ${sampleProducts.slice(0, 3).join(', ')}.`
      : 'Tenemos varios artículos disponibles con foto y precio actualizado.'

  return [
    {
      channel: 'Marketplace',
      title: 'Publicación directa para Marketplace',
      text: `Disponibles en ${businessName}. ${sampleLine}\n\nPuedes ver todas las fotos y precios actualizados aquí:\n${storeUrl}\n\nSi te interesa alguno, toca "Pedir por WhatsApp" directo en el catálogo.`,
    },
    {
      channel: 'Grupos de Facebook',
      title: 'Mensaje cercano para grupos locales',
      text: `Hola a todos, les comparto el catálogo actualizado de ${businessName}. ${sampleLine}\n\nAquí pueden ver fotos, detalles y precios sin compromiso:\n${storeUrl}\n\nCualquier duda los atiendo directo por WhatsApp.`,
    },
    {
      channel: 'Estados de WhatsApp',
      title: 'Texto corto para estados',
      text: `Ya puedes ver todo nuestro catálogo de ${businessName} con fotos y precios actualizados aquí:\n${storeUrl}\n\nElige el que te guste y mándanos mensaje directo.`,
    },
  ]
}

/**
 * Carga únicamente los datos públicos de la tienda por `slug`.
 * Nunca expone contactos, créditos, ajustes privados ni preguntas internas (`details.faq`).
 */
export async function getPublicStoreBySlug(
  db: PrismaClient,
  slug: string
): Promise<PublicStoreData | null> {
  const cleanSlug = slug.trim().toLowerCase()
  if (!cleanSlug || cleanSlug.length > 120) return null

  const business = await db.business.findUnique({
    where: { slug: cleanSlug },
    select: {
      slug: true,
      name: true,
      description: true,
      currency: true,
      serviceAreas: true,
      logoUrl: true,
      whatsappInstance: {
        select: {
          status: true,
          phone: true,
        },
      },
      offerings: {
        where: { isActive: true },
        orderBy: [{ createdAt: 'desc' }],
        take: 200,
        select: {
          id: true,
          type: true,
          name: true,
          description: true,
          price: true,
          compareAtPrice: true,
          durationMinutes: true,
          imageUrls: true,
          details: true,
        },
      },
    },
  })

  if (!business) return null

  const connectedWhatsappPhone =
    business.whatsappInstance?.status === 'CONECTADO'
      ? normalizeWhatsappDigits(business.whatsappInstance.phone)
      : null

  const offerings: PublicStoreOffering[] = business.offerings.map((o) => {
    const parsed = parseOfferingDetails(o.details)
    return {
      id: o.id,
      type: o.type,
      name: o.name,
      description: o.description,
      price: Number(o.price),
      compareAtPrice: o.compareAtPrice !== null ? Number(o.compareAtPrice) : null,
      durationMinutes: o.durationMinutes,
      imageUrls: o.imageUrls,
      condition: parsed?.condition ?? null,
      stock:
        parsed?.stock !== undefined && parsed.stock !== null && String(parsed.stock).trim() !== ''
          ? String(parsed.stock)
          : null,
      facts: parsed?.facts ?? [],
      sellingPoints: parsed?.sellingPoints ?? [],
      whatsappUrl: buildWhatsappOrderUrl(connectedWhatsappPhone, o.name),
    }
  })

  const ogImageSet = new Set<string>()
  for (const item of offerings) {
    if (item.imageUrls[0]) ogImageSet.add(item.imageUrls[0])
    if (ogImageSet.size >= 4) break
  }
  if (business.logoUrl && ogImageSet.size < 4) {
    ogImageSet.add(business.logoUrl)
  }

  return {
    slug: business.slug,
    name: business.name,
    description: business.description,
    currency: business.currency,
    serviceAreas: business.serviceAreas,
    connectedWhatsappPhone,
    ogImages: Array.from(ogImageSet),
    offerings,
  }
}

export interface PublicSitemapStore {
  slug: string
  lastModified: Date
}

/**
 * Devuelve las tiendas públicas que tienen al menos un producto/servicio activo,
 * para indexarlas en `sitemap.xml`.
 */
export async function getPublicSitemapStores(db: PrismaClient): Promise<PublicSitemapStore[]> {
  const businesses = await db.business.findMany({
    where: {
      offerings: { some: { isActive: true } },
    },
    select: {
      slug: true,
      updatedAt: true,
      offerings: {
        where: { isActive: true },
        orderBy: { updatedAt: 'desc' },
        take: 1,
        select: { updatedAt: true },
      },
    },
    orderBy: { updatedAt: 'desc' },
    take: 5000,
  })

  return businesses.map((biz) => {
    const latestOffering = biz.offerings[0]?.updatedAt
    const lastModified =
      latestOffering && latestOffering > biz.updatedAt ? latestOffering : biz.updatedAt
    return { slug: biz.slug, lastModified }
  })
}
