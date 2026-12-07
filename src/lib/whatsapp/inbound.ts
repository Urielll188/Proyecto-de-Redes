import type { PrismaClient } from '@prisma/client'
import { hasModule } from '@/lib/business/modules'
import { buildSalesPrompt, type ChatTurn, type SalesReply } from '@/lib/ai/sales-agent'
import { extractBusinessFicha } from '@/lib/profile/business-profile-schema'
import { isOptOut, wantsHuman, type InboundEvent } from './parse'

/** Etiqueta de contactos personales: la IA y los mensajes automáticos nunca les escriben. */
export const PERSONAL_TAG = 'personal'

/** Créditos que cuesta cada respuesta de la vendedora IA. */
export const AI_REPLY_COST = 1
const HISTORY_LIMIT = 16

export const MESSAGES = {
  optOut: 'Listo, ya no te enviaremos mensajes. Si algún día nos necesitas, aquí estamos. 🙏',
  handoff: 'Te comunico con una persona del equipo, en breve te responde. 🙌',
}

export interface InboundDeps {
  db: PrismaClient
  /** Envía texto por WhatsApp y devuelve el id del mensaje enviado */
  send: (to: string, text: string) => Promise<string | null>
  /** Genera la respuesta de la vendedora (inyectable para pruebas) */
  generate: (prompt: string) => Promise<SalesReply>
}

export type InboundResult =
  | 'ignorado'
  | 'duplicado'
  | 'humano_escribio'
  | 'baja'
  | 'guardado_sin_ia'
  | 'sin_creditos'
  | 'pasado_a_humano'
  | 'respondido'
  | 'error_ia'

type MessageEvent = Extract<InboundEvent, { type: 'message' }>

/** Procesa un mensaje entrante (o saliente escrito desde el teléfono) de un negocio. */
export async function handleInboundMessage(deps: InboundDeps, businessId: string, ev: MessageEvent): Promise<InboundResult> {
  const { db } = deps
  const business = await db.business.findUnique({ where: { id: businessId } })
  if (!business) return 'ignorado'

  const contact = await db.contact.upsert({
    where: { businessId_phone: { businessId, phone: ev.phone } },
    create: { businessId, phone: ev.phone, whatsappJid: ev.jid, name: ev.fromMe ? null : ev.pushName, source: 'ENTRANTE' },
    update: { whatsappJid: ev.jid },
  })
  if (!ev.fromMe && !contact.name && ev.pushName) {
    await db.contact.update({ where: { id: contact.id }, data: { name: ev.pushName } })
  }

  const conversation = await db.conversation.upsert({
    where: { businessId_contactId: { businessId, contactId: contact.id } },
    create: { businessId, contactId: contact.id },
    update: {},
  })

  // Reintentos del webhook: mismo id de WhatsApp → no se procesa dos veces.
  const existing = await db.message.findUnique({
    where: { conversationId_externalId: { conversationId: conversation.id, externalId: ev.externalId } },
  })
  if (existing) return 'duplicado'

  if (ev.fromMe) {
    // ¿Es el eco de un mensaje que mandó la plataforma? (el id puede llegar antes de guardarlo)
    const echo = await db.message.findFirst({
      where: {
        conversationId: conversation.id,
        direction: 'SALIENTE',
        author: { in: ['IA', 'SISTEMA'] },
        body: ev.text,
        createdAt: { gte: new Date(Date.now() - 2 * 60_000) },
      },
    })
    if (echo) {
      if (!echo.externalId) await db.message.update({ where: { id: echo.id }, data: { externalId: ev.externalId } })
      return 'duplicado'
    }
    // Una persona del negocio contestó desde el teléfono: se guarda y la IA se pausa en este chat.
    await db.$transaction([
      db.message.create({
        data: { conversationId: conversation.id, direction: 'SALIENTE', author: 'HUMANO', body: ev.text, mediaType: ev.mediaType, externalId: ev.externalId, createdAt: ev.timestamp },
      }),
      db.conversation.update({ where: { id: conversation.id }, data: { aiEnabled: false } }),
      db.contact.update({ where: { id: contact.id }, data: { lastOutboundAt: ev.timestamp } }),
    ])
    return 'humano_escribio'
  }

  await db.message.create({
    data: { conversationId: conversation.id, direction: 'ENTRANTE', author: 'CONTACTO', body: ev.text, mediaType: ev.mediaType, externalId: ev.externalId, createdAt: ev.timestamp },
  })
  await db.contact.update({
    where: { id: contact.id },
    data: { lastInboundAt: ev.timestamp, ...(contact.stage === 'NUEVO' || contact.stage === 'CONTACTADO' ? { stage: 'INTERESADO' } : {}) },
  })

  const sendAndLog = async (text: string, author: 'IA' | 'SISTEMA') => {
    const msg = await db.message.create({ data: { conversationId: conversation.id, direction: 'SALIENTE', author, body: text } })
    const externalId = await deps.send(contact.whatsappJid ?? ev.jid, text)
    await db.message.update({ where: { id: msg.id }, data: externalId ? { externalId } : {} }).catch(() => undefined)
    await db.contact.update({ where: { id: contact.id }, data: { lastOutboundAt: new Date() } })
  }

  // "BAJA" se respeta siempre, aunque la IA esté apagada.
  if (isOptOut(ev.text)) {
    if (!contact.optedOut) {
      await db.contact.update({ where: { id: contact.id }, data: { optedOut: true, optedOutAt: new Date(), stage: 'PERDIDO' } })
      await db.followUp.updateMany({ where: { contactId: contact.id, status: 'PENDIENTE' }, data: { status: 'CANCELADO' } })
      await sendAndLog(MESSAGES.optOut, 'SISTEMA')
    }
    return 'baja'
  }

  // Cualquier mensaje del cliente cancela los seguimientos pendientes ("ya contestó").
  await db.followUp.updateMany({ where: { contactId: contact.id, status: 'PENDIENTE' }, data: { status: 'CANCELADO' } })

  if (!hasModule(business.enabledModules, 'ventas_ia') || !conversation.aiEnabled || contact.optedOut || contact.tags.includes(PERSONAL_TAG)) {
    return 'guardado_sin_ia'
  }

  if (wantsHuman(ev.text)) {
    await db.conversation.update({ where: { id: conversation.id }, data: { aiEnabled: false } })
    await sendAndLog(MESSAGES.handoff, 'SISTEMA')
    return 'pasado_a_humano'
  }

  if (!ev.text) return 'guardado_sin_ia' // audio, sticker, etc.: lo atiende una persona

  // Cobro del crédito antes de llamar a la IA (atómico: nunca deja saldo negativo).
  const owner = await db.businessMember.findFirst({ where: { businessId, role: 'OWNER' }, orderBy: { createdAt: 'asc' } })
  const charged = await db.business.updateMany({
    where: { id: businessId, creditsBalance: { gte: AI_REPLY_COST } },
    data: { creditsBalance: { decrement: AI_REPLY_COST } },
  })
  if (charged.count === 0 || !owner) return 'sin_creditos'

  const refund = () => db.business.update({ where: { id: businessId }, data: { creditsBalance: { increment: AI_REPLY_COST } } })

  const [offerings, recent] = await Promise.all([
    db.offering.findMany({ where: { businessId, isActive: true }, orderBy: { createdAt: 'asc' }, take: 60 }),
    db.message.findMany({ where: { conversationId: conversation.id }, orderBy: { createdAt: 'desc' }, take: HISTORY_LIMIT }),
  ])
  const history: ChatTurn[] = recent
    .reverse()
    .filter((m) => m.body)
    .map((m) => ({ from: m.direction === 'ENTRANTE' ? 'cliente' : 'negocio', text: m.body! }))

  const prompt = buildSalesPrompt(
    { name: business.name, nicheKey: business.nicheKey, description: business.description, tone: business.tone, serviceAreas: business.serviceAreas, currency: business.currency, ficha: extractBusinessFicha(business.settings) },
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

  const after = await db.business.findUniqueOrThrow({ where: { id: businessId }, select: { creditsBalance: true } })
  await db.creditTransaction.create({
    data: { businessId, userId: owner.userId, amount: -AI_REPLY_COST, balanceAfter: after.creditsBalance, type: 'AI_GENERATION', description: `Vendedora IA · WhatsApp ${contact.phone}` },
  })

  if (result.reply) await sendAndLog(result.reply, 'IA')

  if (result.handoff || result.readyToClose) {
    const note = `[${new Date().toISOString().slice(0, 16).replace('T', ' ')}] ${result.readyToClose ? 'LISTO PARA CERRAR' : 'PASADO A HUMANO'}: ${result.summary}`
    await db.conversation.update({ where: { id: conversation.id }, data: { aiEnabled: false } })
    await db.contact.update({
      where: { id: contact.id },
      data: { notes: contact.notes ? `${contact.notes}\n${note}` : note, ...(result.readyToClose ? { stage: 'NEGOCIANDO' } : {}) },
    })
    if (!result.reply) await sendAndLog(MESSAGES.handoff, 'SISTEMA')
    return 'pasado_a_humano'
  }
  return 'respondido'
}

/** Actualiza el estado de la sesión de WhatsApp del negocio. */
export async function handleConnectionEvent(
  db: PrismaClient,
  businessId: string,
  ev: Extract<InboundEvent, { type: 'connection' } | { type: 'qr' }>
) {
  if (ev.type === 'qr') {
    await db.whatsappInstance.updateMany({ where: { businessId }, data: { status: 'ESPERANDO_QR', lastQr: ev.base64, lastQrAt: new Date() } })
    return
  }
  const status = ev.state === 'open' ? 'CONECTADO' : ev.state === 'connecting' ? 'ESPERANDO_QR' : 'DESCONECTADO'
  await db.whatsappInstance.updateMany({
    where: { businessId },
    data: {
      status,
      ...(ev.state === 'open' ? { connectedAt: new Date(), lastQr: null, ...(ev.phone ? { phone: ev.phone } : {}) } : {}),
    },
  })
}
