import { randomBytes } from 'node:crypto'
import type { MemberRole, PrismaClient } from '@prisma/client'
import { z } from 'zod'
import { getNiche } from './niches'
import { normalizeModules } from './modules'

export const createBusinessInput = z.object({
  name: z.string().trim().min(2, 'El nombre es muy corto').max(80),
  nicheKey: z.string().trim().min(1),
  description: z.string().trim().max(2000).optional(),
  whatsappNumber: z
    .string()
    .trim()
    .transform((v) => v.replace(/\D/g, ''))
    .refine((v) => v.length >= 10 && v.length <= 15, 'Número de WhatsApp inválido')
    .optional(),
  serviceAreas: z.array(z.string().trim().min(1).max(80)).max(50).optional(),
  /** Si se omite, se usan los de la plantilla del giro */
  modules: z.array(z.string()).optional(),
})

export type CreateBusinessInput = z.input<typeof createBusinessInput>

export function slugify(name: string): string {
  const base = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
  return `${base || 'negocio'}-${randomBytes(3).toString('hex')}`
}

/** Crea un negocio y deja al usuario como dueño. */
export async function createBusiness(db: Pick<PrismaClient, 'business'>, ownerUserId: string, rawInput: CreateBusinessInput) {
  const input = createBusinessInput.parse(rawInput)
  const niche = getNiche(input.nicheKey)

  return db.business.create({
    data: {
      name: input.name,
      slug: slugify(input.name),
      nicheKey: niche.key,
      kind: niche.kind,
      description: input.description,
      tone: niche.defaultTone,
      whatsappNumber: input.whatsappNumber,
      serviceAreas: input.serviceAreas ?? [],
      enabledModules: normalizeModules(input.modules ?? niche.modules),
      creditsBalance: 0, // sin gasto de IA hasta que pague
      members: { create: { userId: ownerUserId, role: 'OWNER' } },
    },
  })
}

/** Negocios a los que pertenece un usuario, con su rol. */
export async function listMemberships(db: PrismaClient, userId: string) {
  return db.businessMember.findMany({
    where: { userId },
    orderBy: { createdAt: 'asc' },
    select: {
      role: true,
      business: { select: { id: true, name: true, nicheKey: true, logoUrl: true, enabledModules: true } },
    },
  })
}

/** Rol del usuario en un negocio, o null si no pertenece. */
export async function getMemberRole(db: PrismaClient, userId: string, businessId: string): Promise<MemberRole | null> {
  const m = await db.businessMember.findUnique({
    where: { businessId_userId: { businessId, userId } },
    select: { role: true },
  })
  return m?.role ?? null
}
