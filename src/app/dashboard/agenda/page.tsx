import Link from 'next/link'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { BusinessAccessError, requireBusiness } from '@/lib/business/context'
import { can } from '@/lib/business/permissions'
import { EmptyState, PageHeader, buttonClass } from '@/components/ui'
import { listAppointments, serializeAppointment } from '@/lib/appointments/appointments'
import {
  getDateKeyInTimezone,
  getWeekRangeUtc,
  safeTimezone,
} from '@/lib/appointments/timezone'
import { AgendaClient } from '@/components/dashboard/appointments/AgendaClient'

export const dynamic = 'force-dynamic'

export default async function AgendaPage() {
  let ctx
  try {
    ctx = await requireBusiness({ permission: 'appointments.view', module: 'agenda' })
  } catch (err) {
    if (err instanceof BusinessAccessError) {
      if (err.code === 'NO_SESSION' || err.code === 'NO_BUSINESS') {
        redirect('/onboarding')
      }
      return (
        <div className="mx-auto max-w-4xl">
          <PageHeader
            title="Agenda"
            description="Organiza tus citas por día o semana sin encimar horarios."
          />
          <EmptyState
            title={
              err.code === 'MODULE_DISABLED'
                ? 'Este módulo no está activo'
                : 'No tienes permiso para ver la agenda'
            }
            description={
              err.code === 'MODULE_DISABLED'
                ? 'Activa el módulo de Agenda y citas en la configuración de tu negocio para agendar clientes.'
                : 'Pide al dueño o administrador del negocio que revise tu rol de acceso.'
            }
          >
            {err.code === 'MODULE_DISABLED' && (
              <Link href="/dashboard/negocio" className={buttonClass('primary')}>
                Ir a configuración del negocio
              </Link>
            )}
          </EmptyState>
        </div>
      )
    }
    throw err
  }

  const timezone = safeTimezone(ctx.business.timezone)
  const todayKey = getDateKeyInTimezone(new Date(), timezone)
  const weekRange = getWeekRangeUtc(todayKey, timezone)
  const canEdit = can(ctx.role, 'appointments.edit')

  const [appointments, members, contacts, offerings] = await Promise.all([
    listAppointments(prisma, ctx.business.id, {
      from: weekRange.start,
      to: weekRange.end,
    }),
    prisma.businessMember.findMany({
      where: { businessId: ctx.business.id },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        role: true,
        user: { select: { name: true, email: true } },
      },
    }),
    canEdit
      ? prisma.contact.findMany({
          where: { businessId: ctx.business.id },
          orderBy: [{ name: 'asc' }, { createdAt: 'desc' }],
          take: 300,
          select: { id: true, name: true, phone: true, companyName: true },
        })
      : Promise.resolve([]),
    prisma.offering.findMany({
      where: { businessId: ctx.business.id, isActive: true },
      orderBy: [{ type: 'desc' }, { name: 'asc' }],
      select: { id: true, name: true, durationMinutes: true, type: true },
    }),
  ])

  return (
    <AgendaClient
      timezone={timezone}
      initialTodayKey={todayKey}
      canEdit={canEdit}
      initialAppointments={appointments.map(serializeAppointment)}
      members={members.map((m) => ({
        id: m.id,
        role: m.role,
        name: m.user.name || m.user.email,
      }))}
      contacts={contacts}
      offerings={offerings}
    />
  )
}
