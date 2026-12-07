import { Prisma, type Offering, type OfferingType, type PrismaClient } from '@prisma/client'
import { z } from 'zod'
import {
  offeringDetailsSchema,
  parseOfferingDetails,
  type OfferingDetails,
} from './offering-details'

const priceSchema = z
  .union([z.number(), z.string()])
  .transform((v) => {
    const num = typeof v === 'number' ? v : Number(v.replace(/,/g, '').trim())
    return num
  })
  .refine((n) => Number.isFinite(n) && n >= 0 && n <= 999_999_999.99, 'Precio inválido')

const optionalPriceSchema = z
  .union([z.number(), z.string(), z.null(), z.undefined()])
  .transform((v) => {
    if (v === null || v === undefined || v === '') return null
    const num = typeof v === 'number' ? v : Number(v.replace(/,/g, '').trim())
    return num
  })
  .refine((n) => n === null || (Number.isFinite(n) && n >= 0 && n <= 999_999_999.99), 'Precio de referencia inválido')

const optionalDurationSchema = z
  .union([z.number(), z.string(), z.null(), z.undefined()])
  .transform((v) => {
    if (v === null || v === undefined || v === '') return null
    const num = typeof v === 'number' ? v : Number(v.trim())
    return Number.isFinite(num) ? Math.round(num) : NaN
  })
  .refine((n) => n === null || (Number.isInteger(n) && n >= 5 && n <= 1440), 'Duración inválida (5 a 1440 min)')

const imageUrlSchema = z
  .string()
  .trim()
  .url('URL de imagen inválida')
  .refine((u) => u.startsWith('http://') || u.startsWith('https://'), 'Solo se permiten URLs http/https')

export const createOfferingInput = z.object({
  type: z.enum(['PRODUCT', 'SERVICE']).default('PRODUCT'),
  name: z.string().trim().min(2, 'El nombre debe tener al menos 2 caracteres').max(120),
  description: z.string().trim().max(2000).optional().nullable(),
  price: priceSchema,
  compareAtPrice: optionalPriceSchema.optional(),
  durationMinutes: optionalDurationSchema.optional(),
  imageUrls: z.array(imageUrlSchema).max(10).optional().default([]),
  details: offeringDetailsSchema.optional().nullable(),
  isActive: z.boolean().optional().default(true),
})

export type CreateOfferingInput = z.input<typeof createOfferingInput>

export const updateOfferingInput = z.object({
  type: z.enum(['PRODUCT', 'SERVICE']).optional(),
  name: z.string().trim().min(2, 'El nombre debe tener al menos 2 caracteres').max(120).optional(),
  description: z.string().trim().max(2000).optional().nullable(),
  price: priceSchema.optional(),
  compareAtPrice: optionalPriceSchema.optional(),
  durationMinutes: optionalDurationSchema.optional(),
  imageUrls: z.array(imageUrlSchema).max(10).optional(),
  details: offeringDetailsSchema.optional().nullable(),
  isActive: z.boolean().optional(),
})

export type UpdateOfferingInput = z.input<typeof updateOfferingInput>

export interface SerializedOffering {
  id: string
  type: OfferingType
  name: string
  description: string | null
  price: number
  compareAtPrice: number | null
  durationMinutes: number | null
  imageUrls: string[]
  details: OfferingDetails | null
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export function serializeOffering(o: Offering): SerializedOffering {
  return {
    id: o.id,
    type: o.type,
    name: o.name,
    description: o.description,
    price: Number(o.price),
    compareAtPrice: o.compareAtPrice !== null ? Number(o.compareAtPrice) : null,
    durationMinutes: o.durationMinutes,
    imageUrls: o.imageUrls,
    details: parseOfferingDetails(o.details),
    isActive: o.isActive,
    createdAt: o.createdAt.toISOString(),
    updatedAt: o.updatedAt.toISOString(),
  }
}

export async function listOfferings(db: PrismaClient, businessId: string) {
  return db.offering.findMany({
    where: { businessId },
    orderBy: [{ isActive: 'desc' }, { createdAt: 'desc' }],
  })
}

export async function createOffering(db: PrismaClient, businessId: string, raw: CreateOfferingInput) {
  const input = createOfferingInput.parse(raw)
  return db.offering.create({
    data: {
      businessId,
      type: input.type,
      name: input.name,
      description: input.description || null,
      price: input.price,
      compareAtPrice: input.compareAtPrice ?? null,
      durationMinutes: input.type === 'SERVICE' ? (input.durationMinutes ?? null) : null,
      imageUrls: input.imageUrls,
      ...(input.details !== undefined
        ? { details: input.details === null ? Prisma.JsonNull : (input.details as Prisma.InputJsonValue) }
        : {}),
      isActive: input.isActive,
    },
  })
}

export async function updateOffering(
  db: PrismaClient,
  businessId: string,
  offeringId: string,
  raw: UpdateOfferingInput
) {
  const existing = await db.offering.findFirst({
    where: { id: offeringId, businessId },
    select: { id: true, type: true },
  })
  if (!existing) return null

  const input = updateOfferingInput.parse(raw)
  const effectiveType = input.type ?? existing.type

  return db.offering.update({
    where: { id: offeringId },
    data: {
      ...(input.type !== undefined ? { type: input.type } : {}),
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined ? { description: input.description || null } : {}),
      ...(input.price !== undefined ? { price: input.price } : {}),
      ...(input.compareAtPrice !== undefined ? { compareAtPrice: input.compareAtPrice } : {}),
      ...(input.durationMinutes !== undefined
        ? { durationMinutes: effectiveType === 'SERVICE' ? input.durationMinutes : null }
        : input.type === 'PRODUCT'
          ? { durationMinutes: null }
          : {}),
      ...(input.imageUrls !== undefined ? { imageUrls: input.imageUrls } : {}),
      ...(input.details !== undefined
        ? { details: input.details === null ? Prisma.JsonNull : (input.details as Prisma.InputJsonValue) }
        : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
  })
}

export async function deleteOffering(db: PrismaClient, businessId: string, offeringId: string): Promise<boolean> {
  const deleted = await db.offering.deleteMany({
    where: { id: offeringId, businessId },
  })
  return deleted.count > 0
}
