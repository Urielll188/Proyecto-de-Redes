import type { PrismaClient } from '@prisma/client'
import { addDaysToDateKey, getDateKeyInTimezone, getMondayDateKey, safeTimezone } from '@/lib/appointments/timezone'
import { PERSONAL_TAG } from '@/lib/whatsapp/inbound'

type Db = Pick<PrismaClient, 'order' | 'conversation' | 'message'>

export interface HomeSummary {
  salesToday: number
  /** Cambio contra ayer en %, o null si ayer no hubo ventas. */
  changeVsYesterday: number | null
  /** Ventas pagadas de los últimos 7 días, del más viejo a hoy. */
  week: { dateKey: string; total: number }[]
  /** Chats que esperan respuesta de una persona. */
  waiting: number
  /** Lunes a domingo de esta semana: si llegó al menos un mensaje de un cliente ese día. */
  activeDays: { label: string; active: boolean; today: boolean }[]
  activeStreak: number
  /** Lo último que pasó, para la cinta del inicio. */
  feed: string[]
}

const DAY_LABELS = ['L', 'M', 'M', 'J', 'V', 'S', 'D']

function firstName(name: string | null, phone: string): string {
  // Solo nombres con letras: un contacto guardado como "." o "-" se ve roto.
  const n = name?.trim().split(/\s+/)[0]
  if (n && /\p{L}/u.test(n)) return n
  if (phone.startsWith('fb:') || phone.startsWith('ig:')) return 'Alguien'
  return `…${phone.slice(-4)}`
}

/** Datos del inicio del panel. Solo lee. Una venta es un pedido PAGADO, igual que en Reportes. */
export async function getHomeSummary(db: Db, businessId: string, timezoneInput: string, now = new Date()): Promise<HomeSummary> {
  const tz = safeTimezone(timezoneInput)
  const todayKey = getDateKeyInTimezone(now, tz)
  const since = new Date(now.getTime() - 9 * 86_400_000)

  const [orders, waitingRows, inbound, latestOrders] = await Promise.all([
    db.order.findMany({ where: { businessId, status: 'PAGADO', createdAt: { gte: since } }, select: { total: true, createdAt: true } }),
    db.conversation.findMany({
      where: { businessId, aiEnabled: false, contact: { optedOut: false, NOT: { tags: { has: PERSONAL_TAG } } } },
      select: { contact: { select: { lastInboundAt: true, lastOutboundAt: true } } },
      take: 500,
    }),
    db.message.findMany({
      where: { direction: 'ENTRANTE', createdAt: { gte: since }, conversation: { businessId, contact: { NOT: { tags: { has: PERSONAL_TAG } } } } },
      orderBy: { createdAt: 'desc' },
      take: 400,
      select: { createdAt: true, conversation: { select: { contactId: true, contact: { select: { name: true, phone: true } } } } },
    }),
    db.order.findMany({ where: { businessId }, orderBy: { createdAt: 'desc' }, take: 3, select: { total: true, status: true, createdAt: true } }),
  ])

  const byDay = new Map<string, number>()
  for (const o of orders) {
    const key = getDateKeyInTimezone(o.createdAt, tz)
    byDay.set(key, (byDay.get(key) ?? 0) + Number(o.total))
  }
  const week = Array.from({ length: 7 }, (_, i) => {
    const dateKey = addDaysToDateKey(todayKey, i - 6)
    return { dateKey, total: Math.round(byDay.get(dateKey) ?? 0) }
  })
  const salesToday = week[6].total
  const yesterday = week[5].total
  const changeVsYesterday = yesterday > 0 ? Math.round(((salesToday - yesterday) / yesterday) * 100) : null

  const waiting = waitingRows.filter(({ contact: c }) => c.lastInboundAt && (!c.lastOutboundAt || c.lastInboundAt > c.lastOutboundAt)).length

  const inboundDays = new Set(inbound.map((m) => getDateKeyInTimezone(m.createdAt, tz)))
  const monday = getMondayDateKey(todayKey)
  const activeDays = DAY_LABELS.map((label, i) => {
    const key = addDaysToDateKey(monday, i)
    return { label, active: inboundDays.has(key), today: key === todayKey }
  })
  let activeStreak = 0
  for (let key = todayKey; inboundDays.has(key); key = addDaysToDateKey(key, -1)) activeStreak++

  // Cinta: últimas personas que escribieron (una vez cada una) y últimos pedidos.
  const seen = new Set<string>()
  const events: { at: Date; text: string }[] = []
  for (const m of inbound) {
    if (seen.has(m.conversation.contactId)) continue
    seen.add(m.conversation.contactId)
    events.push({ at: m.createdAt, text: `${firstName(m.conversation.contact.name, m.conversation.contact.phone)} te escribió` })
    if (seen.size >= 5) break
  }
  for (const o of latestOrders) {
    const amount = Number(o.total).toLocaleString('es-MX')
    events.push({ at: o.createdAt, text: o.status === 'PAGADO' ? `Venta cobrada: $${amount}` : `Pedido nuevo por $${amount}` })
  }
  const feed = events.sort((a, b) => b.at.getTime() - a.at.getTime()).map((e) => e.text)

  return { salesToday, changeVsYesterday, week, waiting, activeDays, activeStreak, feed }
}
