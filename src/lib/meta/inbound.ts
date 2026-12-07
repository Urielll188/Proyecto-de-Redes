import type { PrismaClient } from '@prisma/client'
import { hasModule } from '@/lib/business/modules'
import { buildSalesPrompt, type ChatTurn, type SalesReply } from '@/lib/ai/sales-agent'
import { extractBusinessFicha } from '@/lib/profile/business-profile-schema'
import { isOptOut, wantsHuman } from '@/lib/whatsapp/parse'
import { MESSAGES, PERSONAL_TAG } from '@/lib/whatsapp/inbound'
import { resolveMetaAccountByPlatformId } from './account-lookup'
import { MetaGraphClient } from './graph-client'
import { buildMetaContactPhone, type MetaInboundEvent } from './parse'

export const META_AI_REPLY_COST = 1
export const META_WINDOW_MS = 24 * 60 * 60 * 1000
export const PUBLIC_COMMENT_ACK = '¡Te mandé mensaje! 📩'
const HISTORY_LIMIT = 16

export function isWithinMeta24hWindow(lastInboundAt: Date | null, now: Date = new Date()): boolean {
  if (!lastInboundAt) return false
  const diff = now.getTime() - lastInboundAt.getTime()
  return diff >= 0 && diff <= META_WINDOW_MS
}

export type MetaInboundResult =
  | 'ignorado'
  | 'duplicado'
  | 'humano_escribio'
  | 'fuera_de_ventana_24h'
  | 'baja'
  | 'guardado_sin_ia'
  | 'sin_creditos'
  | 'pasado_a_humano'
  | 'respondido'
  | 'error_ia'

export interface MetaInboundDeps {
  db: PrismaClient
  graph: MetaGraphClient
  generate: (prompt: string) => Promise<SalesReply>
  now?: () => Date
}

export async function handleMetaInboundEvent(
  deps: MetaInboundDeps,
  ev: MetaInboundEvent
): Promise<MetaInboundResult> {
  const { db, graph } = deps
  const now = deps.now ? deps.now() : new Date()

  // Nunca responder a comentarios hechos por la propia Página / cuenta del negocio.
  if (ev.kind === 'comment' && ev.fromPage) {
    return 'ignorado'
  }

  const account = await resolveMetaAccountByPlatformId(db, ev.platformId, ev.channel)
  if (!account) return 'ignorado'

  const business = await db.business.findUnique({ where: { id: account.businessId } })
  if (!business) return 'ignorado'

  const peerUserId = ev.kind === 'dm' && ev.fromPage ? ev.recipientId : ev.senderId
  const contactPhone = buildMetaContactPhone(ev.channel, peerUserId)
  const senderName = ev.kind === 'comment' ? ev.senderName : null

  const contact = await db.contact.upsert({
    where: { businessId_phone: { businessId: business.id, phone: contactPhone } },
    create: {
      businessId: business.id,
      phone: contactPhone,
      name: senderName,
      source: 'ENTRANTE',
    },
    update: {},
  })
  if (senderName && !contact.name) {
    await db.contact.update({ where: { id: contact.id }, data: { name: senderName } })
  }

  const conversation = await db.conversation.upsert({
    where: { businessId_contactId: { businessId: business.id, contactId: contact.id } },
    create: { businessId: business.id, contactId: contact.id },
    update: {},
  })

  const inboundExternalId = ev.kind === 'comment' ? `comment:${ev.commentId}` : ev.externalId

  // Deduplicación estricta por mid / comment_id (nunca procesar dos veces el mismo evento)
  const existing = await db.message.findUnique({
    where: {
      conversationId_externalId: {
        conversationId: conversation.id,
        externalId: inboundExternalId,
      },
    },
  })
  if (existing) return 'duplicado'

  // Si es comentario, verificar también que no se haya contestado ya este comment_id en ninguna conversación del negocio
  if (ev.kind === 'comment') {
    const alreadyHandledComment = await db.message.findFirst({
      where: {
        conversation: { businessId: business.id },
        externalId: { in: [inboundExternalId, `comment-reply:${ev.commentId}`] },
      },
      select: { id: true },
    })
    if (alreadyHandledComment) return 'duplicado'
  }

  // Eco / respuesta humana directa desde Messenger o Instagram
  if (ev.kind === 'dm' && ev.fromPage) {
    const echo = await db.message.findFirst({
      where: {
        conversationId: conversation.id,
        direction: 'SALIENTE',
        author: { in: ['IA', 'SISTEMA', 'HUMANO'] },
        body: ev.text,
        createdAt: { gte: new Date(now.getTime() - 2 * 60_000) },
      },
    })
    if (echo) {
      if (!echo.externalId) {
        await db.message
          .update({ where: { id: echo.id }, data: { externalId: inboundExternalId } })
          .catch(() => undefined)
      }
      return 'duplicado'
    }

    await db.$transaction([
      db.message.create({
        data: {
          conversationId: conversation.id,
          direction: 'SALIENTE',
          author: 'HUMANO',
          body: ev.text,
          mediaType: ev.mediaType,
          externalId: inboundExternalId,
          createdAt: ev.timestamp,
        },
      }),
      db.conversation.update({
        where: { id: conversation.id },
        data: { aiEnabled: false, updatedAt: now },
      }),
      db.contact.update({
        where: { id: contact.id },
        data: { lastOutboundAt: ev.timestamp },
      }),
    ])
    return 'humano_escribio'
  }

  // Guardar mensaje o comentario entrante
  const storedBody = ev.kind === 'comment' ? `[Comentario] ${ev.text}` : ev.text
  await db.message.create({
    data: {
      conversationId: conversation.id,
      direction: 'ENTRANTE',
      author: 'CONTACTO',
      body: storedBody,
      mediaType: ev.kind === 'dm' ? ev.mediaType : null,
      externalId: inboundExternalId,
      createdAt: ev.timestamp,
    },
  })

  await db.contact.update({
    where: { id: contact.id },
    data: {
      lastInboundAt: ev.timestamp,
      ...(contact.stage === 'NUEVO' || contact.stage === 'CONTACTADO'
        ? { stage: 'INTERESADO' }
        : {}),
    },
  })

  // Cancelar seguimientos pendientes porque el contacto interactuó
  await db.followUp.updateMany({
    where: { contactId: contact.id, status: 'PENDIENTE' },
    data: { status: 'CANCELADO' },
  })

  // Ventana de 24 horas de Meta: fuera de ella nunca se responde automático
  if (!isWithinMeta24hWindow(ev.timestamp, now)) {
    return 'fuera_de_ventana_24h'
  }

  const sendReplyAndLog = async (text: string, author: 'IA' | 'SISTEMA') => {
    if (ev.kind === 'comment') {
      await graph.replyToCommentPublic({
        channel: ev.channel,
        commentId: ev.commentId,
        accessToken: account.accessToken,
        message: PUBLIC_COMMENT_ACK,
      })
      const privateId = await graph.sendPrivateReplyToComment({
        commentId: ev.commentId,
        accessToken: account.accessToken,
        message: text,
      })
      await db.message.create({
        data: {
          conversationId: conversation.id,
          direction: 'SALIENTE',
          author,
          body: text,
          externalId: privateId ?? `comment-reply:${ev.commentId}`,
          createdAt: now,
        },
      })
    } else {
      const msgId = await graph.sendDirectMessage({
        channel: ev.channel,
        platformId: account.platformId,
        accessToken: account.accessToken,
        recipientId: ev.senderId,
        text,
      })
      await db.message.create({
        data: {
          conversationId: conversation.id,
          direction: 'SALIENTE',
          author,
          body: text,
          externalId: msgId,
          createdAt: now,
        },
      })
    }

    await db.contact.update({
      where: { id: contact.id },
      data: { lastOutboundAt: now },
    })
  }

  // "BAJA" se respeta siempre
  if (isOptOut(ev.text)) {
    if (!contact.optedOut) {
      await db.contact.update({
        where: { id: contact.id },
        data: { optedOut: true, optedOutAt: now, stage: 'PERDIDO' },
      })
      await db.followUp.updateMany({
        where: { contactId: contact.id, status: 'PENDIENTE' },
        data: { status: 'CANCELADO' },
      })
      if (ev.kind === 'dm') {
        await sendReplyAndLog(MESSAGES.optOut, 'SISTEMA')
      }
    }
    return 'baja'
  }

  if (
    !hasModule(business.enabledModules, 'ventas_ia') ||
    !conversation.aiEnabled ||
    contact.optedOut ||
    contact.tags.includes(PERSONAL_TAG)
  ) {
    return 'guardado_sin_ia'
  }

  if (wantsHuman(ev.text)) {
    await db.conversation.update({
      where: { id: conversation.id },
      data: { aiEnabled: false, updatedAt: now },
    })
    await sendReplyAndLog(MESSAGES.handoff, 'SISTEMA')
    return 'pasado_a_humano'
  }

  if (!ev.text) return 'guardado_sin_ia'

  // Cobro atómico de 1 crédito antes de llamar a la IA
  const owner = await db.businessMember.findFirst({
    where: { businessId: business.id, role: 'OWNER' },
    orderBy: { createdAt: 'asc' },
  })
  const charged = await db.business.updateMany({
    where: { id: business.id, creditsBalance: { gte: META_AI_REPLY_COST } },
    data: { creditsBalance: { decrement: META_AI_REPLY_COST } },
  })
  if (charged.count === 0 || !owner) return 'sin_creditos'

  const refund = () =>
    db.business.update({
      where: { id: business.id },
      data: { creditsBalance: { increment: META_AI_REPLY_COST } },
    })

  const [offerings, recent] = await Promise.all([
    db.offering.findMany({
      where: { businessId: business.id, isActive: true },
      orderBy: { createdAt: 'asc' },
      take: 60,
    }),
    db.message.findMany({
      where: { conversationId: conversation.id },
      orderBy: { createdAt: 'desc' },
      take: HISTORY_LIMIT,
    }),
  ])

  const history: ChatTurn[] = recent
    .reverse()
    .filter((m) => m.body)
    .map((m) => ({
      from: m.direction === 'ENTRANTE' ? 'cliente' : 'negocio',
      text: m.body!,
    }))

  const prompt = buildSalesPrompt(
    {
      name: business.name,
      nicheKey: business.nicheKey,
      description: business.description,
      tone: business.tone,
      serviceAreas: business.serviceAreas,
      currency: business.currency,
      ficha: extractBusinessFicha(business.settings),
    },
    offerings.map((o) => ({
      name: o.name,
      type: o.type,
      description: o.description,
      price: o.price.toString(),
      compareAtPrice: o.compareAtPrice?.toString() ?? null,
      durationMinutes: o.durationMinutes,
      hasPhotos: o.imageUrls.length > 0,
      details: o.details,
    })),
    history,
    contact.name
  )

  let result: SalesReply
  try {
    result = await deps.generate(prompt)
  } catch {
    await refund()
    return 'error_ia'
  }

  const after = await db.business.findUniqueOrThrow({
    where: { id: business.id },
    select: { creditsBalance: true },
  })
  const channelLabel = ev.channel === 'INSTAGRAM' ? 'Instagram' : 'Messenger'
  await db.creditTransaction.create({
    data: {
      businessId: business.id,
      userId: owner.userId,
      amount: -META_AI_REPLY_COST,
      balanceAfter: after.creditsBalance,
      type: 'AI_GENERATION',
      description: `Vendedora IA · ${channelLabel} ${peerUserId}`,
    },
  })

  if (result.reply) {
    await sendReplyAndLog(result.reply, 'IA')
  }

  if (result.handoff || result.readyToClose) {
    const note = `[${now.toISOString().slice(0, 16).replace('T', ' ')}] ${
      result.readyToClose ? 'LISTO PARA CERRAR' : 'PASADO A HUMANO'
    }: ${result.summary}`
    await db.conversation.update({
      where: { id: conversation.id },
      data: { aiEnabled: false, updatedAt: now },
    })
    await db.contact.update({
      where: { id: contact.id },
      data: {
        notes: contact.notes ? `${contact.notes}\n${note}` : note,
        ...(result.readyToClose ? { stage: 'NEGOCIANDO' } : {}),
      },
    })
    if (!result.reply) {
      await sendReplyAndLog(MESSAGES.handoff, 'SISTEMA')
    }
    return 'pasado_a_humano'
  }

  return 'respondido'
}
