import { NextResponse } from 'next/server'
import { ZodError } from 'zod'
import { prisma } from '@/lib/prisma'
import { BusinessAccessError, requireBusiness } from '@/lib/business/context'
import {
  AppointmentError,
  getAppointmentById,
  serializeAppointment,
  updateAppointment,
} from '@/lib/appointments/appointments'

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireBusiness({ permission: 'appointments.view', module: 'agenda' })
    const { id } = await context.params

    const appointment = await getAppointmentById(prisma, ctx.business.id, id)
    if (!appointment) {
      return NextResponse.json({ ok: false, error: 'Cita no encontrada.' }, { status: 404 })
    }

    return NextResponse.json({ ok: true, appointment: serializeAppointment(appointment) })
  } catch (err) {
    if (err instanceof BusinessAccessError || err instanceof AppointmentError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status })
    }
    console.error('[GET /api/appointments/[id]]', err)
    return NextResponse.json({ ok: false, error: 'No se pudo consultar la cita.' }, { status: 500 })
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireBusiness({ permission: 'appointments.edit', module: 'agenda' })
    const { id } = await context.params

    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ ok: false, error: 'Los datos enviados no son válidos.' }, { status: 400 })
    }

    const appointment = await updateAppointment(
      prisma,
      ctx.business.id,
      ctx.business.timezone,
      id,
      body
    )

    return NextResponse.json({ ok: true, appointment: serializeAppointment(appointment) })
  } catch (err) {
    if (err instanceof BusinessAccessError || err instanceof AppointmentError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status })
    }
    if (err instanceof ZodError) {
      return NextResponse.json(
        { ok: false, error: err.issues[0]?.message || 'Revisa los cambios de la cita.' },
        { status: 400 }
      )
    }
    console.error('[PATCH /api/appointments/[id]]', err)
    return NextResponse.json({ ok: false, error: 'No se pudo actualizar la cita.' }, { status: 500 })
  }
}
