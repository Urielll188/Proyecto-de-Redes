'use client'

import type { CSSProperties } from 'react'
import Link from 'next/link'
import { BarChart3 } from 'lucide-react'
import { ROLE_LABELS } from '@/lib/business/permissions'
import {
  REPORT_PERIODS,
  REPORT_PERIOD_LABELS,
  type BusinessReport,
} from '@/lib/reports/reports'

interface ReportsClientProps {
  businessName: string
  currency: string
  report: BusinessReport
}

function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(amount)
  } catch {
    return `$${amount.toFixed(2)} ${currency}`
  }
}

export function ReportsClient({ businessName, currency, report }: ReportsClientProps) {
  const periodLabel = REPORT_PERIOD_LABELS[report.period]

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm text-muted">Resumen real de {businessName}</p>
          <h1 className="font-display text-[32px] font-extrabold leading-tight tracking-[-0.035em] text-foreground sm:text-[38px]">
            Reportes
          </h1>
          <p className="mt-1 text-sm text-muted">
            {periodLabel} · horario {report.timezone}
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-full border border-line bg-surface p-1">
          {REPORT_PERIODS.map((p) => (
            <Link
              key={p}
              href={`/dashboard/administracion?periodo=${p}`}
              className={`bz-press inline-flex min-h-11 items-center rounded-full px-4 text-xs font-bold transition-colors ${
                report.period === p
                  ? 'bg-foreground text-background'
                  : 'text-muted hover:text-foreground'
              }`}
            >
              {REPORT_PERIOD_LABELS[p]}
            </Link>
          ))}
        </div>
      </header>

      {!report.hasAnyActivity ? (
        <section className="bz-enter rounded-[28px] border border-dashed border-line bg-surface/90 px-6 py-12 text-center">
          <div
            className="bz-tint mx-auto mb-4 grid size-14 place-items-center rounded-[20px]"
            style={{ '--c': '#b9a4ff' } as CSSProperties}
          >
            <BarChart3 className="size-7" aria-hidden />
          </div>
          <p className="font-display text-xl font-extrabold text-foreground">
            Todavía no hay movimientos en {periodLabel.toLowerCase()}
          </p>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted">
            Cuando registres pedidos o citas en este periodo, verás aquí tus ventas cobradas, lo más vendido, las comisiones del equipo y el cumplimiento de tu agenda.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/dashboard/pedidos"
              className="bz-press inline-flex min-h-12 items-center rounded-full bg-foreground px-6 text-sm font-extrabold text-background"
            >
              Ir a Pedidos
            </Link>
            <Link
              href="/dashboard/agenda"
              className="bz-press inline-flex min-h-12 items-center rounded-full border border-line bg-raised px-5 text-sm font-bold text-foreground"
            >
              Ir a Agenda
            </Link>
          </div>
        </section>
      ) : (
        <>
          {/* Indicadores principales estilo v3 */}
          <div className="bz-stagger grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <section className="flex min-h-[148px] flex-col justify-between rounded-[28px] border border-line bg-tile-teal p-[18px] text-tile-teal-ink">
              <p className="text-xs font-bold opacity-80">Ventas cobradas</p>
              <div>
                <p className="font-display text-[34px] font-extrabold leading-none tracking-[-0.03em] tabular-nums">
                  {formatMoney(report.orders.paidRevenue, currency)}
                </p>
                <p className="mt-1.5 text-xs font-semibold opacity-80">
                  {report.orders.paidCount}{' '}
                  {report.orders.paidCount === 1 ? 'pedido pagado' : 'pedidos pagados'}
                </p>
              </div>
            </section>

            <section className="flex min-h-[148px] flex-col justify-between rounded-[28px] border border-line bg-tile-violet p-[18px] text-tile-violet-ink">
              <p className="text-xs font-bold opacity-80">Pedidos del periodo</p>
              <div>
                <p className="font-display text-[42px] font-extrabold leading-none tracking-[-0.03em] tabular-nums">
                  {report.orders.total}
                </p>
                <p className="mt-1.5 text-xs font-semibold opacity-80">
                  {report.orders.activeCount} en curso · {report.orders.cancelledCount} cancelados
                </p>
              </div>
            </section>

            <section className="flex min-h-[148px] flex-col justify-between rounded-[28px] border border-line bg-surface/90 p-[18px]">
              <p className="text-xs font-bold text-muted">Ticket promedio</p>
              <div>
                <p className="font-display text-[30px] font-extrabold leading-none tracking-[-0.03em] tabular-nums text-foreground">
                  {report.orders.averageTicket !== null
                    ? formatMoney(report.orders.averageTicket, currency)
                    : 'Sin cobros'}
                </p>
                <p className="mt-1.5 text-xs text-muted">
                  {report.orders.averageTicket !== null
                    ? 'Promedio por pedido pagado'
                    : 'Se calcula cuando haya pedidos pagados'}
                </p>
              </div>
            </section>

            <section className="flex min-h-[148px] flex-col justify-between rounded-[28px] border border-line bg-surface/90 p-[18px]">
              <p className="text-xs font-bold text-muted">Citas del periodo</p>
              <div>
                <p className="font-display text-[32px] font-extrabold leading-none tracking-[-0.03em] tabular-nums text-foreground">
                  {report.appointments.completed}{' '}
                  <span className="text-base font-bold text-muted">completadas</span>
                </p>
                <p className="mt-1.5 text-xs text-muted">
                  {report.appointments.lost} perdidas · {report.appointments.upcoming} programadas
                </p>
              </div>
            </section>
          </div>

          <div className="bz-stagger grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Lo más vendido */}
            <section className="space-y-4 rounded-[28px] border border-line bg-surface/90 p-[18px] sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-xl font-extrabold text-foreground">Lo más vendido</h2>
                <span className="rounded-full border border-line bg-raised px-3 py-1 text-xs font-bold text-muted">
                  Pedidos activos y pagados
                </span>
              </div>

              {report.topItems.length === 0 ? (
                <p className="rounded-[20px] border border-dashed border-line bg-raised/50 px-4 py-8 text-center text-sm text-muted">
                  No hay productos o servicios vendidos en este periodo.
                </p>
              ) : (
                <ul className="space-y-2">
                  {report.topItems.map((item, idx) => (
                    <li
                      key={item.key}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-[20px] border border-line bg-raised/60 px-4 py-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className="bz-tint grid size-9 shrink-0 place-items-center rounded-[12px] font-display text-sm font-extrabold"
                          style={{ '--c': idx === 0 ? '#ffd36b' : '#eba463' } as CSSProperties}
                        >
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-bold text-foreground">{item.name}</p>
                          <p className="text-xs text-muted">
                            {item.quantitySold}{' '}
                            {item.quantitySold === 1 ? 'unidad vendida' : 'unidades vendidas'}
                          </p>
                        </div>
                      </div>
                      <p className="font-display text-lg font-extrabold tabular-nums text-accent">
                        {formatMoney(item.revenue, currency)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Comisiones por persona */}
            <section className="space-y-4 rounded-[28px] border border-line bg-surface/90 p-[18px] sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-xl font-extrabold text-foreground">
                  Comisión por persona
                </h2>
                {report.commissions.totalCommission > 0 && (
                  <span
                    className="bz-tint rounded-full px-3 py-1 text-xs font-bold"
                    style={{ '--c': '#eba463' } as CSSProperties}
                  >
                    Total: {formatMoney(report.commissions.totalCommission, currency)}
                  </span>
                )}
              </div>

              {report.commissions.byMember.length === 0 ? (
                <p className="rounded-[20px] border border-dashed border-line bg-raised/50 px-4 py-8 text-center text-sm text-muted">
                  No hay comisiones registradas en pedidos de este periodo.
                </p>
              ) : (
                <ul className="space-y-2">
                  {report.commissions.byMember.map((member) => (
                    <li
                      key={member.memberId}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-[20px] border border-line bg-raised/60 px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-foreground">{member.name}</p>
                        <p className="text-xs text-muted">
                          {ROLE_LABELS[member.role]} · {member.ordersCount}{' '}
                          {member.ordersCount === 1 ? 'pedido' : 'pedidos'} ({member.paidOrdersCount}{' '}
                          {member.paidOrdersCount === 1 ? 'pagado' : 'pagados'})
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-display text-lg font-extrabold tabular-nums text-accent">
                          {formatMoney(member.totalCommission, currency)}
                        </p>
                        <p className="text-xs text-muted">
                          De pagados: {formatMoney(member.paidCommission, currency)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {/* Resumen de citas */}
          <section className="space-y-4 rounded-[28px] border border-line bg-surface/90 p-[18px] sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl font-extrabold text-foreground">
                Citas completadas y perdidas
              </h2>
              <span className="rounded-full border border-line bg-raised px-3 py-1 text-xs font-bold text-muted">
                {report.appointments.total}{' '}
                {report.appointments.total === 1 ? 'cita en total' : 'citas en total'}
              </span>
            </div>

            {report.appointments.total === 0 ? (
              <p className="rounded-[20px] border border-dashed border-line bg-raised/50 px-4 py-8 text-center text-sm text-muted">
                No hay citas agendadas en este periodo.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-[22px] border border-line bg-raised p-4">
                  <p className="text-xs font-bold text-muted">Completadas</p>
                  <p className="mt-1.5 font-display text-3xl font-extrabold tabular-nums text-foreground">
                    {report.appointments.completed}
                  </p>
                  <span
                    className="bz-tint mt-2 inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                    style={{ '--c': '#5eead4' } as CSSProperties}
                  >
                    Atendidas
                  </span>
                </div>

                <div className="rounded-[22px] border border-line bg-raised p-4">
                  <p className="text-xs font-bold text-muted">Perdidas (total)</p>
                  <p className="mt-1.5 font-display text-3xl font-extrabold tabular-nums text-foreground">
                    {report.appointments.lost}
                  </p>
                  <span
                    className="bz-tint mt-2 inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                    style={{ '--c': '#ff5fa2' } as CSSProperties}
                  >
                    Sin concretar
                  </span>
                </div>

                <div className="rounded-[22px] border border-line bg-raised p-4">
                  <p className="text-xs font-bold text-muted">Canceladas</p>
                  <p className="mt-1.5 font-display text-3xl font-extrabold tabular-nums text-foreground">
                    {report.appointments.cancelled}
                  </p>
                </div>

                <div className="rounded-[22px] border border-line bg-raised p-4">
                  <p className="text-xs font-bold text-muted">No asistieron</p>
                  <p className="mt-1.5 font-display text-3xl font-extrabold tabular-nums text-foreground">
                    {report.appointments.noShow}
                  </p>
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}
