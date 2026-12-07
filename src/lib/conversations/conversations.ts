import {
  Prisma,
  type ContactStage,
  type MessageAuthor,
  type MessageDirection,
  type PrismaClient,
  type WhatsappStatus,
} from '@prisma/client'
import { z } from 'zod'
import { extractAiAlert, needsHumanAttention } from '@/lib/crm/contacts'
import { sendFromBusiness } from '@/lib/whatsapp/instance-service'
import {
  getMetaConnectionsStatus,
  resolveMetaAccountForBusiness,
  type MetaConnectionsStatus,
} from '@/lib/meta/account-lookup'
import { MetaGraphClient } from '@/lib/meta/graph-client'
import { isWithinMeta24hWindow } from '@/lib/meta/inbound'
import { parseContactChannel, type ConversationChannel } from '@/lib/meta/parse'

export const CONVERSATION_FILTERS = ['needs_human', 'all', 'ai'] as const
export type ConversationFilter = (typeof CONVERSATION_FILTERS)[number]

export const conversationFilterSchema = z.enum(CONVERSATION_FILTERS).default('all')

export const sendMessageInput = z.object({
  text: z
    .string()
    .trim()
    .min(1, 'Escribe un mensaje antes de enviar.')
    .max(4000, 'El mensaje es demasiado largo (máximo 4,000 caracteres).'),
})

export const toggleAiInput = z.object({
  aiEnabled: z.boolean(),
})

export type SendMessageInput = z.input<typeof sendMessageInput>
export type ToggleAiInput = z.input<typeof toggleAiInput>

export class ConversationError extends Error {
  constructor(
    public readonly code:
      | 'NOT_FOUND'
      | 'OPTED_OUT'
      | 'WHATSAPP_DISCONNECTED'
      | 'META_DISCONNECTED'
      | 'META_WINDOW_EXPIRED'
      | 'SEND_FAILED'
      | 'INVALID_INPUT',
    message: string,
    public readonly status: number
  ) {
    super(message)
    this.name = 'ConversationError'
  }
}

export interface SerializedMessage {
  id: string
  direction: MessageDirection
  author: MessageAuthor
  body: string | null
  mediaUrl: string | null
  mediaType: string | null
  externalId: string | null
  createdAt: string
}

export interface SerializedConversationSummary {
  id: string
  contactId: string
  channel: ConversationChannel
  withinMetaWindow: boolean
  aiEnabled: boolean
  updatedAt: string
  lastActivityAt: string
  needsHuman: boolean
  aiAlert: 'READY_TO_CLOSE' | 'HANDOFF' | null
  contact: {
    id: string
    name: string | null
    companyName: string | null
    phone: string
    stage: ContactStage
    optedOut: boolean
    notes: string | null
    lastInboundAt: string | null
    lastOutboundAt: string | null
  }
  lastMessage: {
    id: string
    direction: MessageDirection
    author: MessageAuthor
    body: string | null
    mediaType: string | null
    createdAt: string
  } | null
}

export interface WhatsappConnectionInfo {
  connected: boolean
  status: WhatsappStatus
  phone: string | null
}

export interface ConversationCounts {
  all: number
  needsHuman: number
  ai: number
}

export interface ListConversationsResult {
  conversations: SerializedConversationSummary[]
  counts: ConversationCounts
  whatsapp: WhatsappConnectionInfo
  metaChannels: MetaConnectionsStatus
}

export interface SendMessageDeps {
  /** Inyectable en pruebas para no enviar mensajes reales por WhatsApp. */
  send?: (to: string, text: string) => Promise<string | null>
  /** Inyectable en pruebas para no llamar a Meta Graph API real. */
  graph?: MetaGraphClient
  now?: () => Date
}

const CONVERSATION_LIST_INCLUDE = {
  contact: {
    select: {
      id: true,
      name: true,
      companyName: true,
      phone: true,
      stage: true,
      optedOut: true,
      notes: true,
      lastInboundAt: true,
      lastOutboundAt: true,
    },
  },
  messages: {
    orderBy: { createdAt: 'desc' as const },
    take: 1,
    select: {
      id: true,
      direction: true,
      author: true,
      body: true,
      mediaType: true,
      createdAt: true,
    },
  },
} as const

type ConversationListRow = Prisma.ConversationGetPayload<{
  include: typeof CONVERSATION_LIST_INCLUDE
}>

export function serializeConversationSummary(row: ConversationListRow): SerializedConversationSummary {
  const lastMsg = row.messages[0] ?? null
  const lastActivityDate = lastMsg?.createdAt ?? row.updatedAt
  const needsHuman = needsHumanAttention({
    aiEnabled: row.aiEnabled,
    lastMessageDirection: lastMsg?.direction ?? null,
  })
  const { channel } = parseContactChannel(row.contact.phone)
  const withinMetaWindow =
    channel === 'WHATSAPP' ? true : isWithinMeta24hWindow(row.contact.lastInboundAt)

  return {
    id: row.id,
    contactId: row.contactId,
    channel,
    withinMetaWindow,
    aiEnabled: row.aiEnabled,
    updatedAt: row.updatedAt.toISOString(),
    lastActivityAt: lastActivityDate.toISOString(),
    needsHuman,
    aiAlert: extractAiAlert(row.contact.notes),
    contact: {
      id: row.contact.id,
      name: row.contact.name,
      companyName: row.contact.companyName,
      phone: row.contact.phone,
      stage: row.contact.stage,
      optedOut: row.contact.optedOut,
      notes: row.contact.notes,
      lastInboundAt: row.contact.lastInboundAt ? row.contact.lastInboundAt.toISOString() : null,
      lastOutboundAt: row.contact.lastOutboundAt ? row.contact.lastOutboundAt.toISOString() : null,
    },
    lastMessage: lastMsg
      ? {
          id: lastMsg.id,
          direction: lastMsg.direction,
          author: lastMsg.author,
          body: lastMsg.body,
          mediaType: lastMsg.mediaType,
          createdAt: lastMsg.createdAt.toISOString(),
        }
      : null,
  }
}

export async function getWhatsappConnectionInfo(
  db: PrismaClient,
  businessId: string
): Promise<WhatsappConnectionInfo> {
  const instance = await db.whatsappInstance.findUnique({
    where: { businessId },
    select: { status: true, phone: true },
  })
  const status: WhatsappStatus = instance?.status ?? 'DESCONECTADO'
  return {
    connected: status === 'CONECTADO',
    status,
    phone: instance?.phone ?? null,
  }
}

export async function listConversations(
  db: PrismaClient,
  businessId: string,
  options: { filter?: ConversationFilter; search?: string } = {}
): Promise<ListConversationsResult> {
  const filter = conversationFilterSchema.parse(options.filter ?? 'all')
  const query = options.search?.trim().toLowerCase() ?? ''
  const queryDigits = query.replace(/\D/g, '')

  const [rows, whatsapp, metaChannels] = await Promise.all([
    db.conversation.findMany({
      where: { businessId },
      include: CONVERSATION_LIST_INCLUDE,
      orderBy: { updatedAt: 'desc' },
      take: 300,
    }),
    getWhatsappConnectionInfo(db, businessId),
    getMetaConnectionsStatus(db, businessId),
  ])

  const allSummaries = rows
    .map(serializeConversationSummary)
    .sort((a, b) => new Date(b.lastActivityAt).getTime() - new Date(a.lastActivityAt).getTime())

  const counts: ConversationCounts = {
    all: allSummaries.length,
    needsHuman: allSummaries.filter((c) => c.needsHuman).length,
    ai: allSummaries.filter((c) => c.aiEnabled).length,
  }

  const filtered = allSummaries.filter((item) => {
    if (filter === 'needs_human' && !item.needsHuman) return false
    if (filter === 'ai' && !item.aiEnabled) return false
    if (!query) return true

    return (
      (item.contact.name ?? '').toLowerCase().includes(query) ||
      (item.contact.companyName ?? '').toLowerCase().includes(query) ||
      item.contact.phone.includes(query) ||
      (queryDigits.length >= 3 && item.contact.phone.includes(queryDigits)) ||
      (item.lastMessage?.body ?? '').toLowerCase().includes(query)
    )
  })

  return {
    conversations: filtered,
    counts,
    whatsapp,
    metaChannels,
  }
}

export async function getConversationDetail(
  db: PrismaClient,
  businessId: string,
  conversationId: string,
  options: { limit?: number } = {}
): Promise<{
  conversation: SerializedConversationSummary
  messages: SerializedMessage[]
  whatsapp: WhatsappConnectionInfo
  metaChannels: MetaConnectionsStatus
} | null> {
  const limit = Math.min(Math.max(options.limit ?? 150, 1), 300)

  const [conv, whatsapp, metaChannels] = await Promise.all([
    db.conversation.findFirst({
      where: { id: conversationId, businessId },
      include: CONVERSATION_LIST_INCLUDE,
    }),
    getWhatsappConnectionInfo(db, businessId),
    getMetaConnectionsStatus(db, businessId),
  ])
  if (!conv) return null

  const recentMessages = await db.message.findMany({
    where: { conversationId: conv.id },
    orderBy: { createdAt: 'desc' },
    take: limit,
    select: {
      id: true,
      direction: true,
      author: true,
      body: true,
      mediaUrl: true,
      mediaType: true,
      externalId: true,
      createdAt: true,
    },
  })

  const messages: SerializedMessage[] = recentMessages.reverse().map((m) => ({
    id: m.id,
    direction: m.direction,
    author: m.author,
    body: m.body,
    mediaUrl: m.mediaUrl,
    mediaType: m.mediaType,
    externalId: m.externalId,
    createdAt: m.createdAt.toISOString(),
  }))

  return {
    conversation: serializeConversationSummary(conv),
    messages,
    whatsapp,
    metaChannels,
  }
}

/**
 * Busca o crea (si el contacto pertenece al negocio y `createIfMissing` es true)
 * la conversación asociada a un contacto, para abrirla directo desde Contactos o Embudo.
 */
export async function resolveConversationForContact(
  db: PrismaClient,
  businessId: string,
  contactId: string,
  options: { createIfMissing?: boolean } = {}
): Promise<string | null> {
  const contact = await db.contact.findFirst({
    where: { id: contactId, businessId },
    select: { id: true },
  })
  if (!contact) return null

  const existing = await db.conversation.findUnique({
    where: { businessId_contactId: { businessId, contactId: contact.id } },
    select: { id: true },
  })
  if (existing) return existing.id

  if (!options.createIfMissing) return null

  const created = await db.conversation.upsert({
    where: { businessId_contactId: { businessId, contactId: contact.id } },
    create: { businessId, contactId: contact.id, aiEnabled: true },
    update: {},
    select: { id: true },
  })
  return created.id
}

export async function sendHumanMessage(
  db: PrismaClient,
  businessId: string,
  conversationId: string,
  raw: SendMessageInput,
  deps: SendMessageDeps = {}
): Promise<{
  message: SerializedMessage
  conversation: SerializedConversationSummary
}> {
  const input = sendMessageInput.parse(raw)

  const conversation = await db.conversation.findFirst({
    where: { id: conversationId, businessId },
    include: {
      contact: {
        select: {
          id: true,
          phone: true,
          whatsappJid: true,
          optedOut: true,
          lastInboundAt: true,
        },
      },
    },
  })

  if (!conversation) {
    throw new ConversationError('NOT_FOUND', 'No se encontró la conversación.', 404)
  }

  if (conversation.contact.optedOut) {
    throw new ConversationError(
      'OPTED_OUT',
      'Este contacto pidió BAJA y no quiere recibir más mensajes.',
      403
    )
  }

  const now = deps.now ? deps.now() : new Date()
  const { channel, externalRecipientId } = parseContactChannel(conversation.contact.phone)
  let externalId: string | null = null

  if (channel === 'WHATSAPP') {
    const whatsapp = await getWhatsappConnectionInfo(db, businessId)
    if (!whatsapp.connected) {
      throw new ConversationError(
        'WHATSAPP_DISCONNECTED',
        'El WhatsApp del negocio no está conectado. Conéctalo antes de responder.',
        409
      )
    }

    const destination = conversation.contact.whatsappJid ?? conversation.contact.phone
    try {
      externalId = deps.send
        ? await deps.send(destination, input.text)
        : await sendFromBusiness(db, businessId, destination, input.text)
    } catch (err) {
      const detail = err instanceof Error ? err.message : 'No se pudo enviar el mensaje por WhatsApp.'
      throw new ConversationError('SEND_FAILED', detail, 502)
    }
  } else {
    const metaAccount = await resolveMetaAccountForBusiness(db, businessId, channel)
    if (!metaAccount) {
      const label = channel === 'INSTAGRAM' ? 'Instagram' : 'Messenger'
      throw new ConversationError(
        'META_DISCONNECTED',
        `La cuenta de ${label} no está conectada. Conéctala en Integraciones antes de responder.`,
        409
      )
    }

    if (!isWithinMeta24hWindow(conversation.contact.lastInboundAt, now)) {
      throw new ConversationError(
        'META_WINDOW_EXPIRED',
        'Pasaron más de 24 horas desde el último mensaje de este cliente. Meta no permite responder fuera de esa ventana.',
        409
      )
    }

    const graph = deps.graph ?? new MetaGraphClient()
    try {
      externalId = deps.send
        ? await deps.send(externalRecipientId, input.text)
        : await graph.sendDirectMessage({
            channel,
            platformId: metaAccount.platformId,
            accessToken: metaAccount.accessToken,
            recipientId: externalRecipientId,
            text: input.text,
          })
    } catch (err) {
      const detail =
        err instanceof Error ? err.message : 'No se pudo enviar el mensaje por Meta.'
      throw new ConversationError('SEND_FAILED', detail, 502)
    }
  }

  const savedMessage = await db.$transaction(async (tx) => {
    let messageRecord = null

    if (externalId) {
      messageRecord = await tx.message.findUnique({
        where: {
          conversationId_externalId: {
            conversationId: conversation.id,
            externalId,
          },
        },
      })
    }

    if (!messageRecord) {
      messageRecord = await tx.message.create({
        data: {
          conversationId: conversation.id,
          direction: 'SALIENTE',
          author: 'HUMANO',
          body: input.text,
          externalId,
          createdAt: now,
        },
      })
    }

    await tx.conversation.update({
      where: { id: conversation.id },
      data: { aiEnabled: false, updatedAt: now },
    })

    await tx.contact.update({
      where: { id: conversation.contact.id },
      data: { lastOutboundAt: now },
    })

    return messageRecord
  })

  const updatedConversation = await db.conversation.findFirstOrThrow({
    where: { id: conversation.id, businessId },
    include: CONVERSATION_LIST_INCLUDE,
  })

  return {
    message: {
      id: savedMessage.id,
      direction: savedMessage.direction,
      author: savedMessage.author,
      body: savedMessage.body,
      mediaUrl: savedMessage.mediaUrl,
      mediaType: savedMessage.mediaType,
      externalId: savedMessage.externalId,
      createdAt: savedMessage.createdAt.toISOString(),
    },
    conversation: serializeConversationSummary(updatedConversation),
  }
}

export async function setConversationAiEnabled(
  db: PrismaClient,
  businessId: string,
  conversationId: string,
  raw: ToggleAiInput
): Promise<SerializedConversationSummary> {
  const input = toggleAiInput.parse(raw)

  const existing = await db.conversation.findFirst({
    where: { id: conversationId, businessId },
    select: { id: true },
  })
  if (!existing) {
    throw new ConversationError('NOT_FOUND', 'No se encontró la conversación.', 404)
  }

  const updated = await db.conversation.update({
    where: { id: existing.id },
    data: { aiEnabled: input.aiEnabled },
    include: CONVERSATION_LIST_INCLUDE,
  })

  return serializeConversationSummary(updated)
}
