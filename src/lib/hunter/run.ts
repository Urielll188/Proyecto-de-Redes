import type { PrismaClient } from '@prisma/client'
import { isOpenHour } from '@/lib/followups/run'
import { fillMessage } from '@/lib/followups/settings'

const DAY = 86_400_000
export const MAX_DAILY = 40
export const OPT_OUT_LINE = 'Si no quieres recibir mensajes, responde BAJA.'

/** El tope sube poco a poco: 5 el primer día y 3 más cada día, hasta el límite de la campaña. */
export const allowedToday = (dailyLimit: number, startedAt: Date, now: Date) =>
  Math.min(dailyLimit, MAX_DAILY, 5 + 3 * Math.floor((now.getTime() - startedAt.getTime()) / DAY))

export interface HunterWhatsapp {
  /** Identificador de WhatsApp del número, o null si no tiene. */
  find: (instanceName: string, phone: string) => Promise<string | null>
  send: (businessId: string, to: string, text: string) => Promise<string | null>
}

/** Escribe a un prospecto por negocio en cada vuelta. Devuelve cuántos mensajes envió. */
export async function runCampaigns(db: PrismaClient, whatsapp: HunterWhatsapp, now = new Date()): Promise<number> {
  const campaigns = await db.campaign.findMany({
    where: {
      status: 'ACTIVA',
      riskAcceptedAt: { not: null },
      business: { enabledModules: { has: 'cazador' }, creditsBalance: { gt: 0 }, whatsappInstance: { status: 'CONECTADO' } },
    },
    include: { business: { include: { whatsappInstance: true } } },
    orderBy: { createdAt: 'asc' },
  })
  const visited = new Set<string>()
  let sent = 0

  for (const campaign of campaigns) {
    const { business } = campaign
    if (visited.has(business.id) || !isOpenHour(now, business.timezone)) continue
    const today = await db.conversation.count({
      where: { businessId: business.id, createdAt: { gt: new Date(now.getTime() - DAY) }, contact: { campaignId: { not: null } } },
    })
    if (today >= allowedToday(campaign.dailyLimit, campaign.riskAcceptedAt!, now)) continue

    const contact = await db.contact.findFirst({
      where: { campaignId: campaign.id, stage: 'NUEVO', optedOut: false, lastInboundAt: null, lastOutboundAt: null },
      orderBy: { createdAt: 'asc' },
    })
    if (!contact) {
      await db.campaign.update({ where: { id: campaign.id }, data: { status: 'TERMINADA' } })
      continue
    }
    visited.add(business.id)

    // Reserva atómica: nadie recibe el primer mensaje dos veces.
    const claimed = await db.contact.updateMany({
      where: { id: contact.id, lastOutboundAt: null, optedOut: false },
      data: { lastOutboundAt: now, stage: 'CONTACTADO' },
    })
    if (claimed.count === 0) continue
    const discard = (notes: string) => db.contact.update({ where: { id: contact.id }, data: { stage: 'PERDIDO', notes } })

    try {
      const jid = await whatsapp.find(business.whatsappInstance!.instanceName, contact.phone)
      if (!jid) {
        await discard('Este número no tiene WhatsApp.')
        continue
      }
      // WhatsApp puede escribir el número distinto (521…). Se guarda igual para reconocer su respuesta y su BAJA.
      const phone = jid.split('@')[0].replace(/\D/g, '')
      const known = await db.contact.findUnique({ where: { businessId_phone: { businessId: business.id, phone } } })
      if (known && known.id !== contact.id) {
        await discard('Ya estaba en tus clientes con el mismo número.')
        continue
      }
      await db.contact.update({ where: { id: contact.id }, data: { phone, whatsappJid: jid } })
      const text = `${fillMessage(campaign.messageTemplate, contact.companyName, false)}\n\n${OPT_OUT_LINE}`
      const conversation = await db.conversation.create({ data: { businessId: business.id, contactId: contact.id, createdAt: now } })
      const message = await db.message.create({ data: { conversationId: conversation.id, direction: 'SALIENTE', author: 'SISTEMA', body: text } })
      const externalId = await whatsapp.send(business.id, jid, text)
      if (externalId) await db.message.update({ where: { id: message.id }, data: { externalId } }).catch(() => undefined)
      sent++
    } catch (error) {
      console.error('[cazador] no se pudo enviar', contact.id, error)
      await discard('No se pudo enviar el mensaje.')
    }
  }
  return sent
}
