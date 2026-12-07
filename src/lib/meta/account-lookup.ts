import type { PrismaClient } from '@prisma/client'
import type { MetaChannel } from './parse'

export interface ResolvedMetaAccount {
  businessId: string
  platformId: string
  provider: 'FACEBOOK' | 'INSTAGRAM'
  accessToken: string
  accountName: string | null
}

function providerForChannel(channel: MetaChannel): 'FACEBOOK' | 'INSTAGRAM' {
  return channel === 'INSTAGRAM' ? 'INSTAGRAM' : 'FACEBOOK'
}

async function resolveFallbackBusinessId(db: PrismaClient, userId: string): Promise<string | null> {
  const member = await db.businessMember.findFirst({
    where: { userId },
    orderBy: { createdAt: 'asc' },
    select: { businessId: true },
  })
  return member?.businessId ?? null
}

/**
 * Ubica el negocio dueño de una Página de Facebook o cuenta de Instagram a partir de su `platformId`
 * buscando primero en `SocialAccount` y luego en `ConnectedAccount`.
 */
export async function resolveMetaAccountByPlatformId(
  db: PrismaClient,
  platformId: string,
  channel: MetaChannel
): Promise<ResolvedMetaAccount | null> {
  const provider = providerForChannel(channel)

  const social = await db.socialAccount.findFirst({
    where: { platformId, provider, isActive: true },
    orderBy: { updatedAt: 'desc' },
    select: {
      businessId: true,
      userId: true,
      platformId: true,
      accessToken: true,
      accountName: true,
    },
  })

  if (social?.accessToken) {
    const businessId = social.businessId ?? (await resolveFallbackBusinessId(db, social.userId))
    if (businessId) {
      return {
        businessId,
        platformId: social.platformId,
        provider,
        accessToken: social.accessToken,
        accountName: social.accountName,
      }
    }
  }

  const connected = await db.connectedAccount.findFirst({
    where: { providerId: platformId, provider, status: 'ACTIVE' },
    orderBy: { updatedAt: 'desc' },
    select: {
      businessId: true,
      userId: true,
      providerId: true,
      accessToken: true,
      pageAccessToken: true,
      accountName: true,
    },
  })

  const connectedToken = connected?.pageAccessToken || connected?.accessToken
  if (connected && connectedToken) {
    const businessId = connected.businessId ?? (await resolveFallbackBusinessId(db, connected.userId))
    if (businessId) {
      return {
        businessId,
        platformId: connected.providerId,
        provider,
        accessToken: connectedToken,
        accountName: connected.accountName,
      }
    }
  }

  return null
}

/** Obtiene la cuenta de Meta conectada para un negocio y canal dado (para envío humano desde Conversaciones). */
export async function resolveMetaAccountForBusiness(
  db: PrismaClient,
  businessId: string,
  channel: MetaChannel
): Promise<ResolvedMetaAccount | null> {
  const provider = providerForChannel(channel)

  const social = await db.socialAccount.findFirst({
    where: { businessId, provider, isActive: true },
    orderBy: { updatedAt: 'desc' },
    select: {
      platformId: true,
      accessToken: true,
      accountName: true,
    },
  })
  if (social?.accessToken) {
    return {
      businessId,
      platformId: social.platformId,
      provider,
      accessToken: social.accessToken,
      accountName: social.accountName,
    }
  }

  const connected = await db.connectedAccount.findFirst({
    where: { businessId, provider, status: 'ACTIVE' },
    orderBy: { updatedAt: 'desc' },
    select: {
      providerId: true,
      accessToken: true,
      pageAccessToken: true,
      accountName: true,
    },
  })
  const connectedToken = connected?.pageAccessToken || connected?.accessToken
  if (connected && connectedToken) {
    return {
      businessId,
      platformId: connected.providerId,
      provider,
      accessToken: connectedToken,
      accountName: connected.accountName,
    }
  }

  // Fallback para cuentas OAuth conectadas antes de asignar businessId
  const owner = await db.businessMember.findFirst({
    where: { businessId, role: 'OWNER' },
    orderBy: { createdAt: 'asc' },
    select: { userId: true },
  })
  if (!owner) return null

  const ownerSocial = await db.socialAccount.findFirst({
    where: { userId: owner.userId, businessId: null, provider, isActive: true },
    orderBy: { updatedAt: 'desc' },
    select: {
      platformId: true,
      accessToken: true,
      accountName: true,
    },
  })
  if (ownerSocial?.accessToken) {
    return {
      businessId,
      platformId: ownerSocial.platformId,
      provider,
      accessToken: ownerSocial.accessToken,
      accountName: ownerSocial.accountName,
    }
  }

  return null
}

export interface MetaConnectionsStatus {
  messengerConnected: boolean
  instagramConnected: boolean
}

export async function getMetaConnectionsStatus(
  db: PrismaClient,
  businessId: string
): Promise<MetaConnectionsStatus> {
  const [fb, ig] = await Promise.all([
    resolveMetaAccountForBusiness(db, businessId, 'MESSENGER'),
    resolveMetaAccountForBusiness(db, businessId, 'INSTAGRAM'),
  ])
  return {
    messengerConnected: Boolean(fb),
    instagramConnected: Boolean(ig),
  }
}
