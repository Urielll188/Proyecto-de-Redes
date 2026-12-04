import type {
  ContactSource,
  ContactStage,
  MessageAuthor,
  MessageDirection,
  PrismaClient,
} from '@prisma/client'
import { z } from 'zod'

export const CONTACT_STAGES: ContactStage[] = [
  'NUEVO',
  'CONTACTADO',
  'INTERESADO',
  'NEGOCIANDO',
  'CLIENTE',
  'PERDIDO',
]

export const CONTACT_STAGE_LABELS: Record<ContactStage, string> = {
  NUEVO: 'Nuevo',
  CONTACTADO: 'Contactado',
  INTERESADO: 'Interesado',
  NEGOCIANDO: 'Negociando',
  CLIENTE: 'Cliente',
  PERDIDO: 'Perdido',
}

export const CONTACT_SOURCE_LABELS: Record<ContactSource, string> = {
  CAZADOR: 'Cazador',
  ENTRANTE: 'WhatsApp entrante',
  MANUAL: 'Manual',
}

export const MESSAGE_AUTHOR_LABELS: Record<MessageAuthor, string> = {
  CONTACTO: 'Cliente',
  IA: 'Vendedora IA',
  HUMANO: 'Equipo',
  SISTEMA: 'Sistema',
}

export function needsHumanAttention(input: {
  aiEnabled: boolean | null
  lastMessageDirection?: MessageDirection | null
}): boolean {
  return input.aiEnabled === false && input.lastMessageDirection === 'ENTRANTE'
}

export function extractAiAlert(
  notes: string | null | undefined
): 'READY_TO_CLOSE' | 'HANDOFF' | null {
  if (!notes) return null
  const upper = notes.toUpperCase()
  if (upper.includes('LISTO PARA CERRAR:')) return 'READY_TO_CLOSE'
  if (upper.includes('PASADO A HUMANO:')) return 'HANDOFF'
  return null
}

export function normalizePhone(raw: string): string {
  return raw.replace(/\D/g, '')
}

const phoneSchema = z
  .string()
  .trim()
  .transform(normalizePhone)
  .refine((v) => v.length >= 10 && v.length <= 15, 'Teléfono inválido (usa código de país, ej. 5215512345678)')

const tagsSchema = z
  .array(z.string().trim().min(1).max(32))
  .max(20)
  .transform((arr) => Array.from(new Set(arr.map((t) => t.toLowerCase()))))

export const createContactInput = z.object({
  phone: phoneSchema,
  name: z.string().trim().max(120).optional().nullable(),
  companyName: z.string().trim().max(120).optional().nullable(),
  address: z.string().trim().max(240).optional().nullable(),
  area: z.string().trim().max(80).optional().nullable(),
  source: z.enum(['CAZADOR', 'ENTRANTE', 'MANUAL']).optional().default('MANUAL'),
  stage: z.enum(['NUEVO', 'CONTACTADO', 'INTERESADO', 'NEGOCIANDO', 'CLIENTE', 'PERDIDO']).optional().default('NUEVO'),
  tags: tagsSchema.optional().default([]),
  notes: z.string().trim().max(3000).optional().nullable(),
  assignedToId: z.string().uuid().optional().nullable(),
})

export type CreateContactInput = z.input<typeof createContactInput>

export const updateContactInput = z.object({
  name: z.string().trim().max(120).optional().nullable(),
  companyName: z.string().trim().max(120).optional().nullable(),
  address: z.string().trim().max(240).optional().nullable(),
  area: z.string().trim().max(80).optional().nullable(),
  stage: z.enum(['NUEVO', 'CONTACTADO', 'INTERESADO', 'NEGOCIANDO', 'CLIENTE', 'PERDIDO']).optional(),
  tags: tagsSchema.optional(),
  notes: z.string().trim().max(3000).optional().nullable(),
  optedOut: z.boolean().optional(),
  assignedToId: z.string().uuid().optional().nullable(),
  aiEnabled: z.boolean().optional(),
})

export type UpdateContactInput = z.input<typeof updateContactInput>

export interface ContactListFilters {
  stage?: ContactStage
  source?: ContactSource
  optedOut?: boolean
  search?: string
}

export async function listContacts(
  db: PrismaClient,
  businessId: string,
  filters: ContactListFilters = {}
) {
  const q = filters.search?.trim()
  return db.contact.findMany({
    where: {
      businessId,
      ...(filters.stage ? { stage: filters.stage } : {}),
      ...(filters.source ? { source: filters.source } : {}),
      ...(filters.optedOut !== undefined ? { optedOut: filters.optedOut } : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { companyName: { contains: q, mode: 'insensitive' } },
              { phone: { contains: q.replace(/\D/g, '') || q } },
              { area: { contains: q, mode: 'insensitive' } },
              { notes: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
    orderBy: [{ updatedAt: 'desc' }],
    take: 200,
    include: {
      assignedTo: {
        select: {
          id: true,
          role: true,
          user: { select: { name: true, email: true } },
        },
      },
      conversations: {
        select: {
          id: true,
          aiEnabled: true,
          messages: {
            select: {
              direction: true,
              author: true,
              body: true,
              createdAt: true,
            },
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
        },
        take: 1,
        orderBy: { updatedAt: 'desc' },
      },
      _count: {
        select: { conversations: true, orders: true, appointments: true },
      },
    },
  })
}

async function verifyAssigneeBelongsToBusiness(
  db: PrismaClient,
  businessId: string,
  assignedToId: string | null | undefined
): Promise<string | null> {
  if (!assignedToId) return null
  const member = await db.businessMember.findFirst({
    where: { id: assignedToId, businessId },
    select: { id: true },
  })
  return member?.id ?? null
}

export async function createContact(db: PrismaClient, businessId: string, raw: CreateContactInput) {
  const input = createContactInput.parse(raw)
  const assignedToId = await verifyAssigneeBelongsToBusiness(db, businessId, input.assignedToId)

  return db.contact.create({
    data: {
      businessId,
      phone: input.phone,
      name: input.name || null,
      companyName: input.companyName || null,
      address: input.address || null,
      area: input.area || null,
      source: input.source,
      stage: input.stage,
      tags: input.tags,
      notes: input.notes || null,
      assignedToId,
    },
    include: {
      assignedTo: {
        select: {
          id: true,
          role: true,
          user: { select: { name: true, email: true } },
        },
      },
      _count: {
        select: { conversations: true, orders: true, appointments: true },
      },
    },
  })
}

export async function updateContact(
  db: PrismaClient,
  businessId: string,
  contactId: string,
  raw: UpdateContactInput
) {
  const existing = await db.contact.findFirst({
    where: { id: contactId, businessId },
    select: { id: true, optedOut: true },
  })
  if (!existing) return null

  const input = updateContactInput.parse(raw)
  const assignedToId =
    input.assignedToId !== undefined
      ? await verifyAssigneeBelongsToBusiness(db, businessId, input.assignedToId)
      : undefined

  const optedOutPatch =
    input.optedOut === undefined
      ? {}
      : {
          optedOut: input.optedOut,
          optedOutAt: input.optedOut ? new Date() : null,
        }

  if (input.aiEnabled !== undefined) {
    await db.conversation.updateMany({
      where: { businessId, contactId },
      data: { aiEnabled: input.aiEnabled },
    })
  }

  return db.contact.update({
    where: { id: contactId },
    data: {
      ...(input.name !== undefined ? { name: input.name || null } : {}),
      ...(input.companyName !== undefined ? { companyName: input.companyName || null } : {}),
      ...(input.address !== undefined ? { address: input.address || null } : {}),
      ...(input.area !== undefined ? { area: input.area || null } : {}),
      ...(input.stage !== undefined ? { stage: input.stage } : {}),
      ...(input.tags !== undefined ? { tags: input.tags } : {}),
      ...(input.notes !== undefined ? { notes: input.notes || null } : {}),
      ...(assignedToId !== undefined ? { assignedToId } : {}),
      ...optedOutPatch,
    },
    include: {
      assignedTo: {
        select: {
          id: true,
          role: true,
          user: { select: { name: true, email: true } },
        },
      },
      conversations: {
        select: {
          id: true,
          aiEnabled: true,
          messages: {
            select: {
              direction: true,
              author: true,
              body: true,
              createdAt: true,
            },
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
        },
        take: 1,
        orderBy: { updatedAt: 'desc' },
      },
      _count: {
        select: { conversations: true, orders: true, appointments: true },
      },
    },
  })
}

export async function deleteContact(db: PrismaClient, businessId: string, contactId: string): Promise<boolean> {
  const res = await db.contact.deleteMany({
    where: { id: contactId, businessId },
  })
  return res.count > 0
}
