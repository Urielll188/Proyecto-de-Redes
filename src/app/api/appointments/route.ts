import { NextResponse } from 'next/server'
import type { AppointmentStatus } from '@prisma/client'
import { ZodError } from 'zod'
import { prisma } from '@/lib/prisma'
import { BusinessAccessError, requireBusiness } from '@/lib/business/context'
import {
  APPOINTMENT_STATUSES,
  AppointmentError,
  createAppointment,
  listAppointments,
  serializeAppointment,
} from '@/lib/appointments/appointments'
import {
  getDateKeyInTimezone,
  getDayRangeUtc,
  getWeekRangeUtc,
  safeTimezone,
} from '@/lib/appointments/timezone'

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/

export async function GET(request: Request) {
  try {
    const ctx = await requireBusiness({ permission: 'appointments.view', module: 'agenda' })
    const tz = safeTimezone(ctx.business.timezone)
    const { searchParams } = new URL(request.url)

    const view = searchParams.get('view') === 'week' ? 'week' : 'day'
    const rawDate = searchParams.get('date')
    const dateKey =
      rawDate && DATE_KEY_RE.test(rawDate) ? rawDate : getDateKeyInTimezone(new Date(), tz)

    const rawStatus = searchParams.get('status')
    const status =
      rawStatus && (APPOINTMENT_STATUSES as readonly string[]).includes(rawStatus)
        ? (rawStatus as AppointmentStatus)
        : undefined
    const assignedToId = searchParams.get('assignedToId') || undefined

    const range =
      view === 'week' ? getWeekRangeUtc(dateKey, tz) : getDayRangeUtc(dateKey, tz)

    const appointments = await listAppointments(prisma, ctx.business.id, {
      from: range.start,
      to: range.end,
      assignedToId,
      status,
    })

    return NextResponse.json({
      ok: true,
      view,
      date: dateKey,
      timezone: tz,
      appointments: appointments.map(serializeAppointment),
    })
  } catch (err) {
    if (err instanceof BusinessAccessError || err instanceof AppointmentError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status })
    }
    console.error('[GET /api/appointments]', err)
    return NextResponse.json(
      { ok: false, error: 'No se pudieron cargar las citas.' },
      { status: 500 }
    )
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireBusiness({ permission: 'appointments.edit', module: 'agenda' })
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ ok: false, error: 'Los datos de la cita no son válidos.' }, { status: 400 })
    }

    const appointment = await createAppointment(
      prisma,
      ctx.business.id,
      ctx.business.timezone,
      body
    )

    return NextResponse.json(
      { ok: true, appointment: serializeAppointment(appointment) },
      { status: 201 }
    )
  } catch (err) {
    if (err instanceof BusinessAccessError || err instanceof AppointmentError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status })
    }
    if (err instanceof ZodError) {
      return NextResponse.json(
        { ok: false, error: err.issues[0]?.message || 'Revisa los datos de la cita.' },
        { status: 400 }
      )
    }
    console.error('[POST /api/appointments]', err)
    return NextResponse.json({ ok: false, error: 'No se pudo agendar la cita.' }, { status: 500 })
  }
}
