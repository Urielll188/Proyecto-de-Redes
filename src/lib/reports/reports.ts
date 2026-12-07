import type { MemberRole, OrderStatus, PrismaClient } from '@prisma/client'
import { z } from 'zod'
import {
  addDaysToDateKey,
  getDateKeyInTimezone,
  safeTimezone,
  zonedDateTimeToUtc,
} from '@/lib/appointments/timezone'

export const REPORT_PERIODS = ['hoy', '7d', '30d'] as const
export type ReportPeriod = (typeof REPORT_PERIODS)[number]

export const REPORT_PERIOD_LABELS: Record<ReportPeriod, string> = {
  hoy: 'Hoy',
  '7d': 'Últimos 7 días',
  '30d': 'Últimos 30 días',
}

export const reportPeriodSchema = z.enum(REPORT_PERIODS)

export function parseReportPeriod(raw: string | undefined | null): ReportPeriod {
  const parsed = reportPeriodSchema.safeParse(raw)
  return parsed.success ? parsed.data : '7d'
}

export function getReportRangeUtc(
  period: ReportPeriod,
  timezone: string,
  now: Date = new Date()
): { start: Date; end: Date; startDateKey: string; endDateKey: string; timezone: string } {
  const tz = safeTimezone(timezone)
  const todayKey = getDateKeyInTimezone(now, tz)
  const daysBack = period === 'hoy' ? 0 : period === '7d' ? 6 : 29
  const startDateKey = addDaysToDateKey(todayKey, -daysBack)
  const tomorrowKey = addDaysToDateKey(todayKey, 1)

  return {
    start: zonedDateTimeToUtc(startDateKey, '00:00', tz),
    end: zonedDateTimeToUtc(tomorrowKey, '00:00', tz),
    startDateKey,
    endDateKey: todayKey,
    timezone: tz,
  }
}

export interface TopSoldItem {
  key: string
  name: string
  quantitySold: number
  revenue: number
}

export interface MemberCommissionSummary {
  memberId: string
  name: string
  role: MemberRole
  ordersCount: number
  paidOrdersCount: number
  totalCommission: number
  paidCommission: number
}

export interface BusinessReport {
  period: ReportPeriod
  timezone: string
  startDateKey: string
  endDateKey: string
  hasAnyActivity: boolean
  orders: {
    total: number
    paidCount: number
    activeCount: number
    cancelledCount: number
    paidRevenue: number
    averageTicket: number | null
    byStatus: Record<OrderStatus, number>
  }
  topItems: TopSoldItem[]
  commissions: {
    totalCommission: number
    paidCommission: number
    byMember: MemberCommissionSummary[]
  }
  appointments: {
    total: number
    completed: number
    lost: number
    cancelled: number
    noShow: number
    upcoming: number
  }
}

export async function getBusinessReport(
  db: PrismaClient,
  businessId: string,
  timezone: string,
  periodInput: ReportPeriod = '7d',
  now: Date = new Date()
): Promise<BusinessReport> {
  const period = reportPeriodSchema.parse(periodInput)
  const range = getReportRangeUtc(period, timezone, now)

  const [orders, appointments] = await Promise.all([
    db.order.findMany({
      where: {
        businessId,
        createdAt: {
          gte: range.start,
          lt: range.end,
        },
      },
      select: {
        id: true,
        status: true,
        total: true,
        commission: true,
        assignedToId: true,
        assignedTo: {
          select: {
            id: true,
            role: true,
            user: {
              select: {
                name: true,
                email: true,
              },
            },
          },
        },
        items: {
          select: {
            offeringId: true,
            name: true,
            unitPrice: true,
            quantity: true,
          },
        },
      },
    }),
    db.appointment.findMany({
      where: {
        businessId,
        startsAt: {
          gte: range.start,
          lt: range.end,
        },
      },
      select: {
        id: true,
        status: true,
      },
    }),
  ])

  const byStatus: Record<OrderStatus, number> = {
    NUEVO: 0,
    CONFIRMADO: 0,
    EN_RUTA: 0,
    ENTREGADO: 0,
    PAGADO: 0,
    CANCELADO: 0,
  }

  let paidRevenueCents = 0
  let paidCount = 0
  let activeCount = 0
  let cancelledCount = 0

  const itemTotals = new Map<string, { name: string; quantitySold: number; revenueCents: number }>()
  const memberTotals = new Map<
    string,
    {
      memberId: string
      name: string
      role: MemberRole
      ordersCount: number
      paidOrdersCount: number
      totalCommissionCents: number
      paidCommissionCents: number
    }
  >()

  let totalCommissionCents = 0
  let paidCommissionCents = 0

  for (const order of orders) {
    byStatus[order.status] += 1

    if (order.status === 'CANCELADO') {
      cancelledCount += 1
      continue
    }

    if (order.status === 'PAGADO') {
      paidCount += 1
      paidRevenueCents += Math.round(Number(order.total) * 100)
    } else {
      activeCount += 1
    }

    // Lo más vendido (pedidos no cancelados)
    for (const item of order.items) {
      const key = item.offeringId ? `offering:${item.offeringId}` : `name:${item.name.toLowerCase()}`
      const lineCents = Math.round(Number(item.unitPrice) * 100) * item.quantity
      const existing = itemTotals.get(key)
      if (existing) {
        existing.quantitySold += item.quantity
        existing.revenueCents += lineCents
      } else {
        itemTotals.set(key, {
          name: item.name,
          quantitySold: item.quantity,
          revenueCents: lineCents,
        })
      }
    }

    // Comisión por persona (pedidos no cancelados con responsable y comisión)
    if (order.assignedTo && order.commission !== null) {
      const commCents = Math.round(Number(order.commission) * 100)
      totalCommissionCents += commCents
      if (order.status === 'PAGADO') {
        paidCommissionCents += commCents
      }

      const memberId = order.assignedTo.id
      const existing = memberTotals.get(memberId)
      if (existing) {
        existing.ordersCount += 1
        existing.totalCommissionCents += commCents
        if (order.status === 'PAGADO') {
          existing.paidOrdersCount += 1
          existing.paidCommissionCents += commCents
        }
      } else {
        memberTotals.set(memberId, {
          memberId,
          name: order.assignedTo.user.name || order.assignedTo.user.email,
          role: order.assignedTo.role,
          ordersCount: 1,
          paidOrdersCount: order.status === 'PAGADO' ? 1 : 0,
          totalCommissionCents: commCents,
          paidCommissionCents: order.status === 'PAGADO' ? commCents : 0,
        })
      }
    }
  }

  const paidRevenue = paidRevenueCents / 100
  const averageTicket =
    paidCount > 0 ? Math.round(paidRevenueCents / paidCount) / 100 : null

  const topItems: TopSoldItem[] = [...itemTotals.entries()]
    .map(([key, v]) => ({
      key,
      name: v.name,
      quantitySold: v.quantitySold,
      revenue: v.revenueCents / 100,
    }))
    .sort((a, b) => b.quantitySold - a.quantitySold || b.revenue - a.revenue)
    .slice(0, 10)

  const byMember: MemberCommissionSummary[] = [...memberTotals.values()]
    .map((m) => ({
      memberId: m.memberId,
      name: m.name,
      role: m.role,
      ordersCount: m.ordersCount,
      paidOrdersCount: m.paidOrdersCount,
      totalCommission: m.totalCommissionCents / 100,
      paidCommission: m.paidCommissionCents / 100,
    }))
    .sort((a, b) => b.totalCommission - a.totalCommission || b.ordersCount - a.ordersCount)

  let completed = 0
  let cancelled = 0
  let noShow = 0
  let upcoming = 0

  for (const appt of appointments) {
    if (appt.status === 'COMPLETADA') completed += 1
    else if (appt.status === 'CANCELADA') cancelled += 1
    else if (appt.status === 'NO_ASISTIO') noShow += 1
    else upcoming += 1
  }

  const lost = cancelled + noShow

  return {
    period,
    timezone: range.timezone,
    startDateKey: range.startDateKey,
    endDateKey: range.endDateKey,
    hasAnyActivity: orders.length > 0 || appointments.length > 0,
    orders: {
      total: orders.length,
      paidCount,
      activeCount,
      cancelledCount,
      paidRevenue,
      averageTicket,
      byStatus,
    },
    topItems,
    commissions: {
      totalCommission: totalCommissionCents / 100,
      paidCommission: paidCommissionCents / 100,
      byMember,
    },
    appointments: {
      total: appointments.length,
      completed,
      lost,
      cancelled,
      noShow,
      upcoming,
    },
  }
}
