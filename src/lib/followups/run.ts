import type { PrismaClient } from '@prisma/client'
import { fillMessage, readFollowUpSettings } from './settings'

const HOUR = 3_600_000
/** Límites para cuidar el número del negocio. */
export const DAILY_LIMIT = 30
const PER_RUN = 3
const OPEN_HOUR = 9
const CLOSE_HOUR = 19

type Send = (businessId: string, to: string, text: string) => Promise<string | null>

const localHour = (now: Date, timeZone: string) =>
  Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone }).format(now))

/** Horario en que los mensajes automáticos pueden salir. */
export const isOpenHour = (now: Date, timeZone: string) => localHour(now, timeZone) >= OPEN_HOUR && localHour(now, timeZone) < CLOSE_HOUR

/**
 * Escribe a quien preguntó y dejó de contestar: una vez a las 24 h y otra a las 72 h de su último mensaje.
 * Nunca escribe a quien pidió BAJA, a quien atiende una persona ni a quien no haya escrito primero.
 */
export async function runFollowUps(db: PrismaClient, send: Send, now = new Date(), pause = async () => {}): Promise<number> {
  const businesses = await db.business.findMany({
    where: {
      enabledModules: { has: 'seguimiento' },
      creditsBalance: { gt: 0 },
      whatsappInstance: { status: 'CONECTADO' },
      settings: { path: ['seguimiento', 'enabled'], equals: true },
    },
  })
  let sent = 0

  for (const business of businesses) {
    if (!isOpenHour(now, business.timezone)) continue
    const today = await db.followUp.count({ where: { businessId: business.id, sentAt: { gt: new Date(now.getTime() - 24 * HOUR) } } })
    const settings = readFollowUpSettings(business.settings)

    const contacts = await db.contact.findMany({
      where: {
        businessId: business.id,
        optedOut: false,
        // Ni contactos personales ni los que llegaron por Messenger o Instagram (no tienen WhatsApp).
        NOT: [{ tags: { has: 'personal' } }, { phone: { startsWith: 'fb:' } }, { phone: { startsWith: 'ig:' } }],
        stage: { notIn: ['CLIENTE', 'PERDIDO'] },
        lastInboundAt: { lte: new Date(now.getTime() - 24 * HOUR), gt: new Date(now.getTime() - 120 * HOUR) },
        lastOutboundAt: { lte: new Date(now.getTime() - 20 * HOUR) },
        conversations: { some: { aiEnabled: true } },
      },
      include: { conversations: { where: { aiEnabled: true }, take: 1 } },
      orderBy: { lastInboundAt: 'asc' },
    })

    let quota = Math.min(PER_RUN, DAILY_LIMIT - today)
    for (const contact of contacts) {
      if (quota <= 0) break
      const lastInbound = contact.lastInboundAt!
      if (contact.lastOutboundAt! < lastInbound) continue // le debemos respuesta: eso no es un seguimiento
      const second = now.getTime() - lastInbound.getTime() >= 72 * HOUR
      const ruleKey = second ? 'visto_72h' : 'visto_24h'

      // Reserva con bloqueo por contacto: aunque haya dos procesos, se envía una sola vez.
      const followUp = await db.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${contact.id}))`
        const exists = await tx.followUp.findFirst({ where: { contactId: contact.id, ruleKey, createdAt: { gt: lastInbound } } })
        return exists ? null : tx.followUp.create({ data: { businessId: business.id, contactId: contact.id, ruleKey, dueAt: now, createdAt: now } })
      })
      if (!followUp) continue
      quota--

      const text = fillMessage(second ? settings.second : settings.first, contact.name)
      const message = await db.message.create({
        data: { conversationId: contact.conversations[0].id, direction: 'SALIENTE', author: 'SISTEMA', body: text },
      })
      try {
        const externalId = await send(business.id, contact.whatsappJid ?? contact.phone, text)
        if (externalId) await db.message.update({ where: { id: message.id }, data: { externalId } }).catch(() => undefined)
        await db.followUp.update({ where: { id: followUp.id }, data: { status: 'ENVIADO', sentAt: now } })
        await db.contact.update({ where: { id: contact.id }, data: { lastOutboundAt: now } })
        sent++
      } catch (error) {
        // Sin reintento: es peor escribirle dos veces que no escribirle.
        console.error('[seguimiento] no se pudo enviar', followUp.id, error)
        await db.message.delete({ where: { id: message.id } })
        await db.followUp.update({ where: { id: followUp.id }, data: { status: 'CANCELADO' } })
      }
      await pause()
    }
  }
  return sent
}
