import { Prisma, type AppointmentStatus, type MemberRole, type PrismaClient } from '@prisma/client'
import { z } from 'zod'
import { safeTimezone, zonedDateTimeToUtc } from './timezone'

export const DEFAULT_APPOINTMENT_MINUTES = 30

export const APPOINTMENT_STATUSES = [
  'PENDIENTE',
  'CONFIRMADA',
  'COMPLETADA',
  'CANCELADA',
  'NO_ASISTIO',
] as const satisfies readonly AppointmentStatus[]

export const APPOINTMENT_STATUS_LABELS: Record<AppointmentStatus, string> = {
  PENDIENTE: 'Pendiente',
  CONFIRMADA: 'Confirmada',
  COMPLETADA: 'Completada',
  CANCELADA: 'Cancelada',
  NO_ASISTIO: 'No asistió',
}

export const APPOINTMENT_STATUS_TONES: Record<
  AppointmentStatus,
  'neutral' | 'accent' | 'success' | 'warning' | 'danger'
> = {
  PENDIENTE: 'warning',
  CONFIRMADA: 'accent',
  COMPLETADA: 'success',
  CANCELADA: 'danger',
  NO_ASISTIO: 'neutral',
}

/** Estados que liberan el horario de la persona asignada. */
const NON_BLOCKING_STATUSES: AppointmentStatus[] = ['CANCELADA', 'NO_ASISTIO']

export class AppointmentError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message)
  }
}

const dateKeySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Usa una fecha válida (AAAA-MM-DD).')
const timeSchema = z.string().regex(/^\d{2}:\d{2}$/, 'Usa una hora válida (HH:MM).')
const isoDateSchema = z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Fecha y hora inválidas.')

export const createAppointmentInput = z
  .object({
    contactId: z.string().trim().min(1, 'Selecciona un contacto.'),
    offeringId: z.string().trim().min(1).nullable().optional(),
    assignedToId: z.string().trim().min(1).nullable().optional(),
    date: dateKeySchema.optional(),
    time: timeSchema.optional(),
    startsAt: isoDateSchema.optional(),
    durationMinutes: z.coerce
      .number()
      .int('La duración debe ser un número entero de minutos.')
      .min(5, 'La duración mínima es de 5 minutos.')
      .max(720, 'La duración máxima es de 12 horas.')
      .nullable()
      .optional(),
    notes: z.string().trim().max(2000).nullable().optional(),
  })
  .refine((v) => Boolean(v.startsAt || (v.date && v.time)), {
    message: 'Indica la fecha y hora de la cita.',
  })

export const updateAppointmentInput = z.object({
  status: z.enum(APPOINTMENT_STATUSES).optional(),
  offeringId: z.string().trim().min(1).nullable().optional(),
  assignedToId: z.string().trim().min(1).nullable().optional(),
  date: dateKeySchema.optional(),
  time: timeSchema.optional(),
  startsAt: isoDateSchema.optional(),
  durationMinutes: z.coerce
    .number()
    .int('La duración debe ser un número entero de minutos.')
    .min(5, 'La duración mínima es de 5 minutos.')
    .max(720, 'La duración máxima es de 12 horas.')
    .nullable()
    .optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
})

export const appointmentInclude = {
  contact: {
    select: {
      id: true,
      name: true,
      phone: true,
      companyName: true,
    },
  },
  offering: {
    select: {
      id: true,
      name: true,
      durationMinutes: true,
      price: true,
    },
  },
  assignedTo: {
    select: {
      id: true,
      role: true,
      user: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
    },
  },
} satisfies Prisma.AppointmentInclude

export type AppointmentWithRelations = Prisma.AppointmentGetPayload<{
  include: typeof appointmentInclude
}>

export interface SerializedAppointment {
  id: string
  status: AppointmentStatus
  startsAt: string
  endsAt: string
  durationMinutes: number
  notes: string | null
  contactId: string
  contact: {
    id: string
    name: string | null
    phone: string
    companyName: string | null
  }
  offeringId: string | null
  offering: {
    id: string
    name: string
    durationMinutes: number | null
    price: number
  } | null
  assignedToId: string | null
  assignedTo: {
    id: string
    role: MemberRole
    name: string
    email: string
  } | null
  createdAt: string
  updatedAt: string
}

export function serializeAppointment(appt: AppointmentWithRelations): SerializedAppointment {
  const durationMinutes = Math.max(
    1,
    Math.round((appt.endsAt.getTime() - appt.startsAt.getTime()) / 60_000)
  )
  return {
    id: appt.id,
    status: appt.status,
    startsAt: appt.startsAt.toISOString(),
    endsAt: appt.endsAt.toISOString(),
    durationMinutes,
    notes: appt.notes,
    contactId: appt.contactId,
    contact: appt.contact,
    offeringId: appt.offeringId,
    offering: appt.offering
      ? {
          id: appt.offering.id,
          name: appt.offering.name,
          durationMinutes: appt.offering.durationMinutes,
          price: Number(appt.offering.price),
        }
      : null,
    assignedToId: appt.assignedToId,
    assignedTo: appt.assignedTo
      ? {
          id: appt.assignedTo.id,
          role: appt.assignedTo.role,
          name: appt.assignedTo.user.name || appt.assignedTo.user.email,
          email: appt.assignedTo.user.email,
        }
      : null,
    createdAt: appt.createdAt.toISOString(),
    updatedAt: appt.updatedAt.toISOString(),
  }
}

function resolveStartDate(
  input: { date?: string; time?: string; startsAt?: string },
  timezone: string
): Date | null {
  if (input.date && input.time) {
    try {
      return zonedDateTimeToUtc(input.date, input.time, timezone)
    } catch {
      throw new AppointmentError(400, 'La fecha u hora seleccionada no es válida.')
    }
  }
  if (input.startsAt) {
    const parsed = new Date(input.startsAt)
    if (Number.isNaN(parsed.getTime())) {
      throw new AppointmentError(400, 'La fecha y hora de la cita no son válidas.')
    }
    return parsed
  }
  return null
}

/**
 * Adquiere un bloqueo transaccional por (businessId, assignedToId) en Postgres y verifica
 * que no existan citas encimadas activas, incluso si llegan dos peticiones al mismo tiempo.
 */
async function assertNoOverlap(
  tx: Prisma.TransactionClient,
  params: {
    businessId: string
    assignedToId: string | null
    startsAt: Date
    endsAt: Date
    status: AppointmentStatus
    excludeAppointmentId?: string
  }
): Promise<void> {
  if (!params.assignedToId || NON_BLOCKING_STATUSES.includes(params.status)) {
    return
  }

  const lockKey = `appt:${params.businessId}:${params.assignedToId}`
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`

  const conflict = await tx.appointment.findFirst({
    where: {
      businessId: params.businessId,
      assignedToId: params.assignedToId,
      status: { notIn: NON_BLOCKING_STATUSES },
      ...(params.excludeAppointmentId ? { id: { not: params.excludeAppointmentId } } : {}),
      startsAt: { lt: params.endsAt },
      endsAt: { gt: params.startsAt },
    },
    select: { id: true, startsAt: true, endsAt: true },
  })

  if (conflict) {
    throw new AppointmentError(
      409,
      'Esta persona ya tiene otra cita en ese horario. Elige otra hora o asigna a alguien más.'
    )
  }
}

export interface ListAppointmentsFilter {
  from?: Date
  to?: Date
  assignedToId?: string
  status?: AppointmentStatus
}

export async function listAppointments(
  db: PrismaClient,
  businessId: string,
  filter: ListAppointmentsFilter = {}
): Promise<AppointmentWithRelations[]> {
  const where: Prisma.AppointmentWhereInput = { businessId }

  if (filter.from && filter.to) {
    // Incluye cualquier cita que se traslape con el rango visible [from, to)
    where.startsAt = { lt: filter.to }
    where.endsAt = { gt: filter.from }
  } else if (filter.from) {
    where.endsAt = { gt: filter.from }
  } else if (filter.to) {
    where.startsAt = { lt: filter.to }
  }

  if (filter.assignedToId) {
    where.assignedToId = filter.assignedToId
  }

  if (filter.status) {
    where.status = filter.status
  }

  return db.appointment.findMany({
    where,
    include: appointmentInclude,
    orderBy: [{ startsAt: 'asc' }],
  })
}

export async function getAppointmentById(
  db: PrismaClient,
  businessId: string,
  appointmentId: string
): Promise<AppointmentWithRelations | null> {
  return db.appointment.findFirst({
    where: { id: appointmentId, businessId },
    include: appointmentInclude,
  })
}

export async function createAppointment(
  db: PrismaClient,
  businessId: string,
  timezone: string,
  rawInput: unknown
): Promise<AppointmentWithRelations> {
  const data = createAppointmentInput.parse(rawInput)
  const tz = safeTimezone(timezone)
  const startsAt = resolveStartDate(data, tz)
  if (!startsAt) {
    throw new AppointmentError(400, 'Indica la fecha y hora de la cita.')
  }

  return db.$transaction(async (tx) => {
    const contact = await tx.contact.findFirst({
      where: { id: data.contactId, businessId },
      select: { id: true },
    })
    if (!contact) {
      throw new AppointmentError(404, 'El contacto seleccionado no existe en este negocio.')
    }

    let offeringDuration: number | null = null
    let offeringId: string | null = null
    if (data.offeringId) {
      const offering = await tx.offering.findFirst({
        where: { id: data.offeringId, businessId, isActive: true },
        select: { id: true, durationMinutes: true },
      })
      if (!offering) {
        throw new AppointmentError(400, 'El servicio seleccionado no existe o está inactivo.')
      }
      offeringId = offering.id
      offeringDuration = offering.durationMinutes
    }

    let assignedToId: string | null = null
    if (data.assignedToId) {
      const member = await tx.businessMember.findFirst({
        where: { id: data.assignedToId, businessId },
        select: { id: true },
      })
      if (!member) {
        throw new AppointmentError(400, 'La persona asignada no pertenece a este negocio.')
      }
      assignedToId = member.id
    }

    const effectiveMinutes =
      data.durationMinutes && data.durationMinutes > 0
        ? data.durationMinutes
        : offeringDuration && offeringDuration > 0
          ? offeringDuration
          : DEFAULT_APPOINTMENT_MINUTES

    const endsAt = new Date(startsAt.getTime() + effectiveMinutes * 60_000)

    await assertNoOverlap(tx, {
      businessId,
      assignedToId,
      startsAt,
      endsAt,
      status: 'PENDIENTE',
    })

    return tx.appointment.create({
      data: {
        businessId,
        contactId: contact.id,
        offeringId,
        assignedToId,
        startsAt,
        endsAt,
        status: 'PENDIENTE',
        notes: data.notes?.trim() ? data.notes.trim() : null,
      },
      include: appointmentInclude,
    })
  })
}

export async function updateAppointment(
  db: PrismaClient,
  businessId: string,
  timezone: string,
  appointmentId: string,
  rawInput: unknown
): Promise<AppointmentWithRelations> {
  const data = updateAppointmentInput.parse(rawInput)
  const tz = safeTimezone(timezone)

  if ((data.date && !data.time) || (!data.date && data.time)) {
    throw new AppointmentError(400, 'Para reagendar indica tanto la fecha como la hora.')
  }

  return db.$transaction(async (tx) => {
    const existing = await tx.appointment.findFirst({
      where: { id: appointmentId, businessId },
      include: {
        offering: { select: { durationMinutes: true } },
      },
    })
    if (!existing) {
      throw new AppointmentError(404, 'Cita no encontrada.')
    }

    let nextOfferingId = existing.offeringId
    let nextOfferingDuration = existing.offering?.durationMinutes ?? null

    if (data.offeringId !== undefined) {
      if (data.offeringId === null) {
        nextOfferingId = null
        nextOfferingDuration = null
      } else {
        const offering = await tx.offering.findFirst({
          where: { id: data.offeringId, businessId },
          select: { id: true, durationMinutes: true },
        })
        if (!offering) {
          throw new AppointmentError(400, 'El servicio seleccionado no pertenece a este negocio.')
        }
        nextOfferingId = offering.id
        nextOfferingDuration = offering.durationMinutes
      }
    }

    let nextAssignedToId = existing.assignedToId
    if (data.assignedToId !== undefined) {
      if (data.assignedToId === null) {
        nextAssignedToId = null
      } else {
        const member = await tx.businessMember.findFirst({
          where: { id: data.assignedToId, businessId },
          select: { id: true },
        })
        if (!member) {
          throw new AppointmentError(400, 'La persona asignada no pertenece a este negocio.')
        }
        nextAssignedToId = member.id
      }
    }

    const parsedStart = resolveStartDate(data, tz)
    const nextStartsAt = parsedStart ?? existing.startsAt

    const currentDuration = Math.max(
      1,
      Math.round((existing.endsAt.getTime() - existing.startsAt.getTime()) / 60_000)
    )

    let nextMinutes = currentDuration
    if (data.durationMinutes && data.durationMinutes > 0) {
      nextMinutes = data.durationMinutes
    } else if (data.offeringId !== undefined) {
      nextMinutes =
        nextOfferingDuration && nextOfferingDuration > 0
          ? nextOfferingDuration
          : DEFAULT_APPOINTMENT_MINUTES
    }

    const nextEndsAt = new Date(nextStartsAt.getTime() + nextMinutes * 60_000)
    const nextStatus = data.status ?? existing.status

    await assertNoOverlap(tx, {
      businessId,
      assignedToId: nextAssignedToId,
      startsAt: nextStartsAt,
      endsAt: nextEndsAt,
      status: nextStatus,
      excludeAppointmentId: existing.id,
    })

    return tx.appointment.update({
      where: { id: existing.id },
      data: {
        status: nextStatus,
        offeringId: nextOfferingId,
        assignedToId: nextAssignedToId,
        startsAt: nextStartsAt,
        endsAt: nextEndsAt,
        ...(data.notes !== undefined
          ? { notes: data.notes?.trim() ? data.notes.trim() : null }
          : {}),
      },
      include: appointmentInclude,
    })
  })
}
