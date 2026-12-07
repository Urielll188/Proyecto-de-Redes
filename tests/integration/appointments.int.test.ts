/**
 * Pruebas de integración del módulo de Agenda (duración, zona horaria, empalmes concurrentes y aislamiento).
 * Solo corren si TEST_DATABASE_URL está definida (nunca apuntar a producción).
 */
import { PrismaClient } from '@prisma/client'
import { afterAll, describe, expect, it } from 'vitest'
import { createBusiness } from '@/lib/business/service'
import { createOffering } from '@/lib/catalog/offerings'
import { createContact } from '@/lib/crm/contacts'
import {
  AppointmentError,
  createAppointment,
  getAppointmentById,
  listAppointments,
  updateAppointment,
} from '@/lib/appointments/appointments'
import {
  getDateKeyInTimezone,
  getDayRangeUtc,
  getTimeInTimezone,
  zonedDateTimeToUtc,
} from '@/lib/appointments/timezone'

const url = process.env.TEST_DATABASE_URL
const db = url ? new PrismaClient({ datasources: { db: { url } } }) : null

describe.skipIf(!db)('módulo de Agenda (integración)', () => {
  const tag = `apt-${Date.now()}`

  afterAll(async () => {
    await db!.appointment.deleteMany({ where: { business: { name: { startsWith: tag } } } })
    await db!.contact.deleteMany({ where: { business: { name: { startsWith: tag } } } })
    await db!.offering.deleteMany({ where: { business: { name: { startsWith: tag } } } })
    await db!.business.deleteMany({ where: { name: { startsWith: tag } } })
    await db!.user.deleteMany({ where: { email: { startsWith: tag } } })
    await db!.$disconnect()
  })

  it('calcula endsAt desde durationMinutes (o 30 min por defecto) usando siempre business.timezone', async () => {
    const owner = await db!.user.create({
      data: { email: `${tag}-tz@x.com`, supabaseAuthId: `${tag}-tz`, name: 'Dra. Sofía' },
    })
    const biz = await createBusiness(db!, owner.id, {
      name: `${tag} Clínica`,
      nicheKey: 'consultorio',
      modules: ['agenda'],
    })
    await db!.business.update({
      where: { id: biz.id },
      data: { timezone: 'America/Mexico_City' },
    })
    const member = await db!.businessMember.findFirstOrThrow({ where: { businessId: biz.id } })

    const svc45 = await createOffering(db!, biz.id, {
      name: 'Consulta completa',
      type: 'SERVICE',
      price: 600,
      durationMinutes: 45,
    })
    const svcNoDuration = await createOffering(db!, biz.id, {
      name: 'Revisión rápida',
      type: 'SERVICE',
      price: 250,
    })
    const contact = await createContact(db!, biz.id, {
      phone: '5215520003001',
      name: 'Jorge Ramos',
    })

    const a1 = await createAppointment(db!, biz.id, 'America/Mexico_City', {
      contactId: contact.id,
      offeringId: svc45.id,
      assignedToId: member.id,
      date: '2026-12-10',
      time: '09:00',
    })
    expect((a1.endsAt.getTime() - a1.startsAt.getTime()) / 60_000).toBe(45)
    expect(getDateKeyInTimezone(a1.startsAt, 'America/Mexico_City')).toBe('2026-12-10')
    expect(getTimeInTimezone(a1.startsAt, 'America/Mexico_City')).toBe('09:00')
    expect(getTimeInTimezone(a1.endsAt, 'America/Mexico_City')).toBe('09:45')

    // Cita pegada (back-to-back) a las 09:45 sin durationMinutes -> debe durar 30 min y NO encimarse
    const a2 = await createAppointment(db!, biz.id, 'America/Mexico_City', {
      contactId: contact.id,
      offeringId: svcNoDuration.id,
      assignedToId: member.id,
      date: '2026-12-10',
      time: '09:45',
    })
    expect((a2.endsAt.getTime() - a2.startsAt.getTime()) / 60_000).toBe(30)
    expect(getTimeInTimezone(a2.endsAt, 'America/Mexico_City')).toBe('10:15')

    // Listado del día en America/Mexico_City
    const dayRange = getDayRangeUtc('2026-12-10', 'America/Mexico_City')
    const list = await listAppointments(db!, biz.id, { from: dayRange.start, to: dayRange.end })
    expect(list.map((x) => x.id)).toEqual([a1.id, a2.id])

    // Verifica que zonedDateTimeToUtc respeta husos distintos (CDMX UTC-6 vs UTC)
    const utcFromCdmx = zonedDateTimeToUtc('2026-12-10', '09:00', 'America/Mexico_City')
    expect(utcFromCdmx.toISOString()).toBe('2026-12-10T15:00:00.000Z')
  })

  it('impide citas encimadas de la misma persona, incluso con dos peticiones simultáneas, y permite tras cancelar', async () => {
    const owner = await db!.user.create({
      data: { email: `${tag}-race@x.com`, supabaseAuthId: `${tag}-race`, name: 'Dr. Luis' },
    })
    const otherUser = await db!.user.create({
      data: { email: `${tag}-other@x.com`, supabaseAuthId: `${tag}-other`, name: 'Dra. Elena' },
    })

    const biz = await createBusiness(db!, owner.id, {
      name: `${tag} Spa`,
      nicheKey: 'estetica',
      modules: ['agenda'],
    })
    const m1 = await db!.businessMember.findFirstOrThrow({ where: { businessId: biz.id } })
    const m2 = await db!.businessMember.create({
      data: { businessId: biz.id, userId: otherUser.id, role: 'SELLER' },
    })
    const contact = await createContact(db!, biz.id, {
      phone: '5215520003002',
      name: 'Valeria Cruz',
    })

    // Dos peticiones simultáneas para la misma persona en horario empalmado (11:00–11:30 y 11:15–11:45)
    const [r1, r2] = await Promise.allSettled([
      createAppointment(db!, biz.id, 'America/Mexico_City', {
        contactId: contact.id,
        assignedToId: m1.id,
        date: '2026-12-11',
        time: '11:00',
      }),
      createAppointment(db!, biz.id, 'America/Mexico_City', {
        contactId: contact.id,
        assignedToId: m1.id,
        date: '2026-12-11',
        time: '11:15',
      }),
    ])

    const fulfilled = [r1, r2].filter((r) => r.status === 'fulfilled')
    const rejected = [r1, r2].filter((r) => r.status === 'rejected')
    expect(fulfilled).toHaveLength(1)
    expect(rejected).toHaveLength(1)
    const err = (rejected[0] as PromiseRejectedResult).reason
    expect(err).toBeInstanceOf(AppointmentError)
    expect((err as AppointmentError).status).toBe(409)

    const booked = (fulfilled[0] as PromiseFulfilledResult<Awaited<ReturnType<typeof createAppointment>>>).value

    // Otra persona (m2) SÍ puede atender a esa misma hora
    const m2Appt = await createAppointment(db!, biz.id, 'America/Mexico_City', {
      contactId: contact.id,
      assignedToId: m2.id,
      date: '2026-12-11',
      time: '11:00',
    })
    expect(m2Appt.assignedToId).toBe(m2.id)

    // Reagendar m2Appt hacia m1 en el mismo horario debe fallar con 409
    await expect(
      updateAppointment(db!, biz.id, 'America/Mexico_City', m2Appt.id, {
        assignedToId: m1.id,
      })
    ).rejects.toMatchObject({ status: 409 })

    // Si cancelamos la cita de m1, el horario queda libre y ahora sí se puede agendar
    await updateAppointment(db!, biz.id, 'America/Mexico_City', booked.id, {
      status: 'CANCELADA',
    })
    const rebooked = await createAppointment(db!, biz.id, 'America/Mexico_City', {
      contactId: contact.id,
      assignedToId: m1.id,
      date: '2026-12-11',
      time: '11:00',
    })
    expect(rebooked.status).toBe('PENDIENTE')
  })

  it('aísla citas y referencias (contacto, servicio, miembro) entre negocios', async () => {
    const owner = await db!.user.create({
      data: { email: `${tag}-iso@x.com`, supabaseAuthId: `${tag}-iso` },
    })
    const bizA = await createBusiness(db!, owner.id, { name: `${tag} Biz A`, nicheKey: 'consultorio' })
    const bizB = await createBusiness(db!, owner.id, { name: `${tag} Biz B`, nicheKey: 'consultorio' })
    const memberA = await db!.businessMember.findFirstOrThrow({ where: { businessId: bizA.id } })
    const contactA = await createContact(db!, bizA.id, { phone: '5215520003099', name: 'Paciente A' })
    const contactB = await createContact(db!, bizB.id, { phone: '5215520003098', name: 'Paciente B' })

    const apptA = await createAppointment(db!, bizA.id, 'America/Mexico_City', {
      contactId: contactA.id,
      assignedToId: memberA.id,
      date: '2026-12-12',
      time: '15:00',
    })

    // Biz B no ve ni edita citas de Biz A
    expect(await getAppointmentById(db!, bizB.id, apptA.id)).toBeNull()
    await expect(
      updateAppointment(db!, bizB.id, 'America/Mexico_City', apptA.id, { status: 'CONFIRMADA' })
    ).rejects.toMatchObject({ status: 404 })

    // Biz B no puede crear cita con contacto o miembro de Biz A
    await expect(
      createAppointment(db!, bizB.id, 'America/Mexico_City', {
        contactId: contactA.id,
        date: '2026-12-12',
        time: '16:00',
      })
    ).rejects.toMatchObject({ status: 404 })

    await expect(
      createAppointment(db!, bizB.id, 'America/Mexico_City', {
        contactId: contactB.id,
        assignedToId: memberA.id,
        date: '2026-12-12',
        time: '16:00',
      })
    ).rejects.toMatchObject({ status: 400 })
  })
})
