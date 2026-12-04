import { createHash, randomBytes } from 'node:crypto'
import type { MemberRole, PrismaClient } from '@prisma/client'
import { z } from 'zod'
import { canAssignRole } from '@/lib/business/permissions'

export const INVITE_TTL_DAYS = 7

export const createInviteInput = z.object({
  email: z.string().trim().toLowerCase().email('Correo electrónico inválido').max(160),
  role: z.enum(['OWNER', 'ADMIN', 'SELLER', 'OPERATOR']),
})

export type CreateInviteInput = z.input<typeof createInviteInput>

export const updateMemberRoleInput = z.object({
  role: z.enum(['OWNER', 'ADMIN', 'SELLER', 'OPERATOR']),
})

export function generateInviteToken(): string {
  return randomBytes(32).toString('base64url')
}

export function hashInviteToken(rawToken: string): string {
  return createHash('sha256').update(rawToken.trim()).digest('hex')
}

export function isInviteExpired(expiresAt: Date, now: Date = new Date()): boolean {
  return expiresAt.getTime() <= now.getTime()
}

export class InviteError extends Error {
  constructor(
    public readonly code: 'NOT_FOUND' | 'EXPIRED' | 'ALREADY_ACCEPTED' | 'EMAIL_MISMATCH' | 'ALREADY_MEMBER' | 'FORBIDDEN',
    message: string
  ) {
    super(message)
  }

  get status(): number {
    switch (this.code) {
      case 'NOT_FOUND':
        return 404
      case 'FORBIDDEN':
      case 'EMAIL_MISMATCH':
        return 403
      case 'EXPIRED':
      case 'ALREADY_ACCEPTED':
      case 'ALREADY_MEMBER':
        return 409
    }
  }
}

export async function createBusinessInvite(
  db: PrismaClient,
  params: {
    businessId: string
    invitedById: string
    actorRole: MemberRole
    email: string
    role: MemberRole
    expiresInDays?: number
  }
) {
  const parsed = createInviteInput.parse({ email: params.email, role: params.role })
  if (!canAssignRole(params.actorRole, parsed.role)) {
    throw new InviteError('FORBIDDEN', 'No tienes permiso para invitar con ese rol.')
  }

  // Verificar si ya es miembro del negocio
  const existingUser = await db.user.findUnique({
    where: { email: parsed.email },
    select: { id: true },
  })
  if (existingUser) {
    const existingMember = await db.businessMember.findUnique({
      where: { businessId_userId: { businessId: params.businessId, userId: existingUser.id } },
      select: { id: true },
    })
    if (existingMember) {
      throw new InviteError('ALREADY_MEMBER', 'Esta persona ya forma parte del negocio.')
    }
  }

  // Invalidar invitaciones pendientes anteriores del mismo correo en el mismo negocio
  await db.businessInvite.deleteMany({
    where: {
      businessId: params.businessId,
      email: parsed.email,
      acceptedAt: null,
    },
  })

  const rawToken = generateInviteToken()
  const tokenHash = hashInviteToken(rawToken)
  const ttlMs = (params.expiresInDays ?? INVITE_TTL_DAYS) * 24 * 60 * 60 * 1000
  const expiresAt = new Date(Date.now() + ttlMs)

  const invite = await db.businessInvite.create({
    data: {
      businessId: params.businessId,
      email: parsed.email,
      role: parsed.role,
      tokenHash,
      invitedById: params.invitedById,
      expiresAt,
    },
    select: {
      id: true,
      email: true,
      role: true,
      expiresAt: true,
      createdAt: true,
    },
  })

  return { invite, rawToken }
}

export async function findInviteByRawToken(db: PrismaClient, rawToken: string) {
  const trimmed = rawToken.trim()
  if (!trimmed) return null
  const tokenHash = hashInviteToken(trimmed)
  return db.businessInvite.findUnique({
    where: { tokenHash },
    include: {
      business: { select: { id: true, name: true, nicheKey: true } },
      invitedBy: { select: { name: true, email: true } },
    },
  })
}

export async function acceptBusinessInvite(
  db: PrismaClient,
  params: {
    rawToken: string
    userId: string
    userEmail: string
  }
) {
  const invite = await findInviteByRawToken(db, params.rawToken)
  if (!invite) {
    throw new InviteError('NOT_FOUND', 'Invitación no encontrada o revocada.')
  }
  if (invite.acceptedAt) {
    throw new InviteError('ALREADY_ACCEPTED', 'Esta invitación ya fue utilizada.')
  }
  if (isInviteExpired(invite.expiresAt)) {
    throw new InviteError('EXPIRED', 'Esta invitación ya expiró. Pide una nueva al administrador.')
  }
  if (invite.email.toLowerCase() !== params.userEmail.trim().toLowerCase()) {
    throw new InviteError(
      'EMAIL_MISMATCH',
      `Esta invitación fue enviada para ${invite.email}, pero iniciaste sesión con ${params.userEmail}.`
    )
  }

  return db.$transaction(async (tx) => {
    const existing = await tx.businessMember.findUnique({
      where: { businessId_userId: { businessId: invite.businessId, userId: params.userId } },
      select: { id: true, role: true },
    })

    if (!existing) {
      await tx.businessMember.create({
        data: {
          businessId: invite.businessId,
          userId: params.userId,
          role: invite.role,
        },
      })
    }

    await tx.businessInvite.update({
      where: { id: invite.id },
      data: { acceptedAt: new Date() },
    })

    return {
      businessId: invite.businessId,
      businessName: invite.business.name,
      role: existing?.role ?? invite.role,
    }
  })
}

export interface MemberGuardCandidate {
  id: string
  userId: string
  role: MemberRole
}

export function checkCanModifyMember(params: {
  members: MemberGuardCandidate[]
  actorRole: MemberRole
  actorUserId: string
  target: MemberGuardCandidate
  nextRole?: MemberRole
}): { ok: true } | { ok: false; reason: string } {
  const { members, actorRole, actorUserId, target, nextRole } = params

  if (!canAssignRole(actorRole, target.role)) {
    return { ok: false, reason: 'No tienes permiso para modificar a un miembro con ese rol.' }
  }

  if (nextRole && !canAssignRole(actorRole, nextRole)) {
    return { ok: false, reason: 'No tienes permiso para asignar ese rol.' }
  }

  const ownerCount = members.filter((m) => m.role === 'OWNER').length
  const isRemovingOwner = target.role === 'OWNER' && (!nextRole || nextRole !== 'OWNER')

  if (isRemovingOwner && ownerCount <= 1) {
    return { ok: false, reason: 'El negocio debe tener al menos un dueño activo.' }
  }

  if (!nextRole && target.userId === actorUserId) {
    return { ok: false, reason: 'No puedes eliminarte a ti mismo desde esta vista.' }
  }

  return { ok: true }
}
