export type MetaChannel = 'MESSENGER' | 'INSTAGRAM'
export type ConversationChannel = 'WHATSAPP' | 'MESSENGER' | 'INSTAGRAM'

export type MetaInboundEvent =
  | {
      kind: 'dm'
      channel: MetaChannel
      platformId: string
      senderId: string
      recipientId: string
      externalId: string
      fromPage: boolean
      text: string
      mediaType: string | null
      timestamp: Date
    }
  | {
      kind: 'comment'
      channel: MetaChannel
      platformId: string
      commentId: string
      parentId: string | null
      senderId: string
      senderName: string | null
      fromPage: boolean
      text: string
      timestamp: Date
    }

export function buildMetaContactPhone(channel: MetaChannel, userId: string): string {
  const cleanId = userId.trim()
  return channel === 'INSTAGRAM' ? `ig:${cleanId}` : `fb:${cleanId}`
}

export function parseContactChannel(phone: string): {
  channel: ConversationChannel
  externalRecipientId: string
} {
  if (phone.startsWith('fb:')) {
    return { channel: 'MESSENGER', externalRecipientId: phone.slice(3) }
  }
  if (phone.startsWith('ig:')) {
    return { channel: 'INSTAGRAM', externalRecipientId: phone.slice(3) }
  }
  return { channel: 'WHATSAPP', externalRecipientId: phone }
}

/** Formatea `Contact.phone` sin mostrar `+fb:...` ni `+ig:...` como si fueran teléfonos de WhatsApp. */
export function formatContactHandle(phone: string): string {
  if (phone.startsWith('fb:')) return `Messenger · ${phone.slice(3)}`
  if (phone.startsWith('ig:')) return `Instagram · ${phone.slice(3)}`
  return `+${phone}`
}

export function isWhatsappContactPhone(phone: string): boolean {
  return !phone.startsWith('fb:') && !phone.startsWith('ig:')
}

function toDateFromMetaTimestamp(raw: unknown): Date {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    // Meta usa milisegundos en messaging y segundos en feed/comments
    const ms = raw > 1_000_000_000_000 ? raw : raw * 1000
    return new Date(ms)
  }
  if (typeof raw === 'string' && raw.trim()) {
    const asNum = Number(raw)
    if (Number.isFinite(asNum)) {
      const ms = asNum > 1_000_000_000_000 ? asNum : asNum * 1000
      return new Date(ms)
    }
    const parsed = new Date(raw)
    if (!Number.isNaN(parsed.getTime())) return parsed
  }
  return new Date()
}

function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null
}

function asString(v: unknown): string {
  return typeof v === 'string' ? v.trim() : ''
}

/**
 * Extrae eventos de Messenger, Instagram DM, comentarios de Página de Facebook
 * y comentarios de Instagram a partir del cuerpo JSON del webhook de Meta.
 */
export function parseMetaWebhookPayload(payload: unknown): MetaInboundEvent[] {
  const root = asRecord(payload)
  if (!root) return []

  const objectType = asString(root.object).toLowerCase()
  if (objectType !== 'page' && objectType !== 'instagram') return []

  const channel: MetaChannel = objectType === 'instagram' ? 'INSTAGRAM' : 'MESSENGER'
  const entries = Array.isArray(root.entry) ? root.entry : []
  const events: MetaInboundEvent[] = []

  for (const rawEntry of entries) {
    const entry = asRecord(rawEntry)
    if (!entry) continue
    const platformId = asString(entry.id)
    if (!platformId) continue

    // 1) Mensajes directos (Messenger e Instagram DM)
    const messagingList = Array.isArray(entry.messaging) ? entry.messaging : []
    for (const rawItem of messagingList) {
      const item = asRecord(rawItem)
      if (!item) continue
      const message = asRecord(item.message)
      if (!message) continue
      // Ignora mensajes eliminados/reacciones sin contenido real
      if (message.is_deleted === true) continue

      const mid = asString(message.mid)
      const senderId = asString(asRecord(item.sender)?.id)
      const recipientId = asString(asRecord(item.recipient)?.id)
      if (!mid || !senderId || !recipientId) continue

      const text = asString(message.text)
      const attachments = Array.isArray(message.attachments) ? message.attachments : []
      const firstAttachment = attachments.length > 0 ? asRecord(attachments[0]) : null
      const mediaType = firstAttachment ? asString(firstAttachment.type) || 'media' : null
      if (!text && !mediaType) continue

      const fromPage = message.is_echo === true || senderId === platformId
      events.push({
        kind: 'dm',
        channel,
        platformId,
        senderId,
        recipientId,
        externalId: mid,
        fromPage,
        text,
        mediaType,
        timestamp: toDateFromMetaTimestamp(item.timestamp ?? entry.time),
      })
    }

    // 2) Comentarios (Facebook Page feed y comentarios de Instagram)
    const changes = Array.isArray(entry.changes) ? entry.changes : []
    for (const rawChange of changes) {
      const change = asRecord(rawChange)
      if (!change) continue
      const field = asString(change.field)
      const value = asRecord(change.value)
      if (!value) continue

      if (channel === 'MESSENGER' && field === 'feed') {
        const itemKind = asString(value.item)
        const verb = asString(value.verb)
        if (itemKind !== 'comment' || verb !== 'add') continue

        const commentId = asString(value.comment_id)
        const from = asRecord(value.from)
        const senderId = asString(from?.id)
        const senderName = asString(from?.name) || null
        const text = asString(value.message)
        if (!commentId || !senderId || !text) continue

        events.push({
          kind: 'comment',
          channel: 'MESSENGER',
          platformId,
          commentId,
          parentId: asString(value.parent_id) || asString(value.post_id) || null,
          senderId,
          senderName,
          fromPage: senderId === platformId,
          text,
          timestamp: toDateFromMetaTimestamp(value.created_time ?? entry.time),
        })
      } else if (channel === 'INSTAGRAM' && field === 'comments') {
        const commentId = asString(value.id)
        const from = asRecord(value.from)
        const senderId = asString(from?.id)
        const senderName = asString(from?.username) || asString(from?.name) || null
        const text = asString(value.text)
        if (!commentId || !senderId || !text) continue

        const media = asRecord(value.media)
        events.push({
          kind: 'comment',
          channel: 'INSTAGRAM',
          platformId,
          commentId,
          parentId: asString(value.parent_id) || asString(media?.id) || null,
          senderId,
          senderName,
          fromPage: senderId === platformId,
          text,
          timestamp: toDateFromMetaTimestamp(value.timestamp ?? entry.time),
        })
      }
    }
  }

  return events
}
