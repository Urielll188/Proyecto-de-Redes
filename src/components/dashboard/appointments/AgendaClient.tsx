'use client'

import { useCallback, useMemo, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import type { AppointmentStatus, MemberRole, OfferingType } from '@prisma/client'
import { CalendarDays, ChevronLeft, ChevronRight, Plus, X } from 'lucide-react'
import {
  APPOINTMENT_STATUSES,
  APPOINTMENT_STATUS_LABELS,
  DEFAULT_APPOINTMENT_MINUTES,
  type SerializedAppointment,
} from '@/lib/appointments/appointments'
import { formatContactHandle } from '@/lib/meta/parse'
import {
  addDaysToDateKey,
  getDateKeyInTimezone,
  getMondayDateKey,
  getTimeInTimezone,
  zonedDateTimeToUtc,
} from '@/lib/appointments/timezone'

interface MemberOption {
  id: string
  role: MemberRole
  name: string
}

interface ContactOption {
  id: string
  name: string | null
  phone: string
  companyName: string | null
}

interface OfferingOption {
  id: string
  name: string
  durationMinutes: number | null
  type: OfferingType
}

interface AgendaClientProps {
  timezone: string
  initialTodayKey: string
  canEdit: boolean
  initialAppointments: SerializedAppointment[]
  members: MemberOption[]
  contacts: ContactOption[]
  offerings: OfferingOption[]
}

const APPT_STATUS_COLORS: Record<AppointmentStatus, string> = {
  PENDIENTE: '#ffd36b',
  CONFIRMADA: '#b9a4ff',
  COMPLETADA: '#5eead4',
  CANCELADA: '#ff5fa2',
  NO_ASISTIO: '#eba463',
}

const INPUT_CLASS =
  'min-h-11 w-full rounded-[16px] border border-line bg-raised px-3.5 py-2 text-base text-foreground placeholder:text-muted focus:border-accent focus:outline-none sm:text-sm'

function capitalizeFirst(text: string): string {
  if (!text) return text
  return text.charAt(0).toUpperCase() + text.slice(1)
}

function formatDayHeading(dateKey: string, timezone: string): string {
  try {
    const noonUtc = zonedDateTimeToUtc(dateKey, '12:00', timezone)
    const label = new Intl.DateTimeFormat('es-MX', {
      timeZone: timezone,
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(noonUtc)
    return capitalizeFirst(label)
  } catch {
    return dateKey
  }
}

function formatShortDay(dateKey: string, timezone: string): { weekday: string; dayMonth: string } {
  try {
    const noonUtc = zonedDateTimeToUtc(dateKey, '12:00', timezone)
    const weekday = capitalizeFirst(
      new Intl.DateTimeFormat('es-MX', { timeZone: timezone, weekday: 'short' })
        .format(noonUtc)
        .replace(/\.$/, '')
    )
    const dayMonth = new Intl.DateTimeFormat('es-MX', {
      timeZone: timezone,
      day: 'numeric',
      month: 'short',
    }).format(noonUtc)
    return { weekday, dayMonth }
  } catch {
    return { weekday: '', dayMonth: dateKey }
  }
}

function formatTimeRange(startsAtIso: string, endsAtIso: string, timezone: string): string {
  const start = getTimeInTimezone(new Date(startsAtIso), timezone)
  const end = getTimeInTimezone(new Date(endsAtIso), timezone)
  return `${start} – ${end}`
}

export function AgendaClient({
  timezone,
  initialTodayKey,
  canEdit,
  initialAppointments,
  members,
  contacts,
  offerings,
}: AgendaClientProps) {
  const [view, setView] = useState<'day' | 'week'>('day')
  const [selectedDate, setSelectedDate] = useState<string>(initialTodayKey)
  const [memberFilter, setMemberFilter] = useState<string>('TODOS')
  const [appointments, setAppointments] = useState<SerializedAppointment[]>(initialAppointments)
  const [loadingRange, setLoadingRange] = useState(false)
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)

  const [showCreate, setShowCreate] = useState(false)
  const [contactId, setContactId] = useState(contacts[0]?.id ?? '')
  const [offeringId, setOfferingId] = useState(offerings[0]?.id ?? '')
  const [assignedToId, setAssignedToId] = useState(members[0]?.id ?? '')
  const [createDate, setCreateDate] = useState(initialTodayKey)
  const [createTime, setCreateTime] = useState('10:00')
  const [createNotes, setCreateNotes] = useState('')
  const [submittingCreate, setSubmittingCreate] = useState(false)

  const [editingId, setEditingId] = useState<string | null>(null)
  const [editDate, setEditDate] = useState('')
  const [editTime, setEditTime] = useState('')
  const [editStatus, setEditStatus] = useState<AppointmentStatus>('PENDIENTE')
  const [editOfferingId, setEditOfferingId] = useState('')
  const [editAssignedToId, setEditAssignedToId] = useState('')
  const [editNotes, setEditNotes] = useState('')
  const [savingId, setSavingId] = useState<string | null>(null)

  const selectedOffering = useMemo(
    () => offerings.find((o) => o.id === offeringId) ?? null,
    [offerings, offeringId]
  )

  const weekDays = useMemo(() => {
    const monday = getMondayDateKey(selectedDate)
    return Array.from({ length: 7 }, (_, i) => addDaysToDateKey(monday, i))
  }, [selectedDate])

  const loadRange = useCallback(async (nextView: 'day' | 'week', nextDate: string) => {
    setLoadingRange(true)
    setFeedback(null)
    try {
      const params = new URLSearchParams({
        view: nextView === 'week' ? 'week' : 'week',
        date: nextDate,
      })
      const res = await fetch(`/api/appointments?${params.toString()}`)
      const json = (await res.json().catch(() => null)) as
        | { ok: boolean; appointments?: SerializedAppointment[]; error?: string }
        | null
      if (!res.ok || !json?.ok || !json.appointments) {
        setFeedback({ kind: 'error', text: json?.error || 'No se pudieron cargar las citas.' })
        return
      }
      setAppointments(json.appointments)
    } catch {
      setFeedback({ kind: 'error', text: 'No se pudo conectar para consultar la agenda.' })
    } finally {
      setLoadingRange(false)
    }
  }, [])

  function handleNavigate(step: number) {
    const delta = view === 'week' ? step * 7 : step
    const nextDate = addDaysToDateKey(selectedDate, delta)
    setSelectedDate(nextDate)
    setCreateDate(nextDate)
    void loadRange(view, nextDate)
  }

  function handleGoToday() {
    setSelectedDate(initialTodayKey)
    setCreateDate(initialTodayKey)
    void loadRange(view, initialTodayKey)
  }

  function handleChangeDate(nextDate: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(nextDate)) return
    setSelectedDate(nextDate)
    setCreateDate(nextDate)
    void loadRange(view, nextDate)
  }

  const visibleAppointments = useMemo(() => {
    return appointments.filter((appt) => {
      if (memberFilter !== 'TODOS' && appt.assignedToId !== memberFilter) return false
      return true
    })
  }, [appointments, memberFilter])

  const appointmentsByDay = useMemo(() => {
    const map = new Map<string, SerializedAppointment[]>()
    for (const day of weekDays) {
      map.set(day, [])
    }
    for (const appt of visibleAppointments) {
      const key = getDateKeyInTimezone(new Date(appt.startsAt), timezone)
      const list = map.get(key)
      if (list) {
        list.push(appt)
      } else {
        map.set(key, [appt])
      }
    }
    return map
  }, [visibleAppointments, weekDays, timezone])

  const dayAppointments = useMemo(
    () => appointmentsByDay.get(selectedDate) ?? [],
    [appointmentsByDay, selectedDate]
  )

  async function handleCreateSubmit(event: React.FormEvent) {
    event.preventDefault()
    setFeedback(null)
    if (!contactId) {
      setFeedback({ kind: 'error', text: 'Selecciona un cliente para agendar la cita.' })
      return
    }

    setSubmittingCreate(true)
    try {
      const res = await fetch('/api/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contactId,
          offeringId: offeringId || null,
          assignedToId: assignedToId || null,
          date: createDate,
          time: createTime,
          notes: createNotes.trim() || null,
        }),
      })
      const json = (await res.json().catch(() => null)) as
        | { ok: boolean; appointment?: SerializedAppointment; error?: string }
        | null

      if (!res.ok || !json?.ok || !json.appointment) {
        setFeedback({ kind: 'error', text: json?.error || 'No se pudo agendar la cita.' })
        return
      }

      setShowCreate(false)
      setCreateNotes('')
      setSelectedDate(createDate)
      await loadRange(view, createDate)
      setFeedback({ kind: 'ok', text: 'Cita agendada correctamente.' })
    } catch {
      setFeedback({ kind: 'error', text: 'No se pudo conectar para agendar la cita.' })
    } finally {
      setSubmittingCreate(false)
    }
  }

  function openEdit(appt: SerializedAppointment) {
    setEditingId(appt.id)
    setEditDate(getDateKeyInTimezone(new Date(appt.startsAt), timezone))
    setEditTime(getTimeInTimezone(new Date(appt.startsAt), timezone))
    setEditStatus(appt.status)
    setEditOfferingId(appt.offeringId ?? '')
    setEditAssignedToId(appt.assignedToId ?? '')
    setEditNotes(appt.notes ?? '')
    setFeedback(null)
  }

  async function patchAppointment(
    appointmentId: string,
    payload: Record<string, unknown>,
    successText: string
  ) {
    setFeedback(null)
    setSavingId(appointmentId)
    try {
      const res = await fetch(`/api/appointments/${appointmentId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = (await res.json().catch(() => null)) as
        | { ok: boolean; appointment?: SerializedAppointment; error?: string }
        | null

      if (!res.ok || !json?.ok || !json.appointment) {
        setFeedback({ kind: 'error', text: json?.error || 'No se pudo actualizar la cita.' })
        return false
      }

      await loadRange(view, selectedDate)
      setFeedback({ kind: 'ok', text: successText })
      return true
    } catch {
      setFeedback({ kind: 'error', text: 'No se pudo conectar para actualizar la cita.' })
      return false
    } finally {
      setSavingId(null)
    }
  }

  async function handleSaveEdit(appointmentId: string) {
    const ok = await patchAppointment(
      appointmentId,
      {
        date: editDate,
        time: editTime,
        status: editStatus,
        offeringId: editOfferingId || null,
        assignedToId: editAssignedToId || null,
        notes: editNotes.trim() || null,
      },
      'Cita actualizada.'
    )
    if (ok) {
      setEditingId(null)
    }
  }

  function renderAppointmentCard(appt: SerializedAppointment) {
    const isEditing = editingId === appt.id
    const isBusy = savingId === appt.id

    return (
      <article
        key={appt.id}
        className="space-y-3 rounded-[24px] border border-line bg-raised p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-display text-lg font-extrabold tabular-nums text-accent">
                {formatTimeRange(appt.startsAt, appt.endsAt, timezone)}
              </span>
              <span
                className="bz-tint rounded-full px-3 py-0.5 text-xs font-bold"
                style={{ '--c': APPT_STATUS_COLORS[appt.status] } as CSSProperties}
              >
                {APPOINTMENT_STATUS_LABELS[appt.status]}
              </span>
            </div>
            <p className="font-display text-base font-bold text-foreground">
              {appt.contact.name || appt.contact.companyName || formatContactHandle(appt.contact.phone)}
            </p>
            <p className="text-xs text-muted">
              {formatContactHandle(appt.contact.phone)} · Duración: {appt.durationMinutes} min
            </p>
          </div>

          <div className="text-left text-xs sm:text-right">
            <p className="font-bold text-foreground">{appt.offering ? appt.offering.name : 'Cita general'}</p>
            <p className="mt-0.5 text-muted">
              Atiende: {appt.assignedTo ? appt.assignedTo.name : 'Sin asignar'}
            </p>
          </div>
        </div>

        {appt.notes && (
          <p className="rounded-[16px] border border-line bg-surface px-3.5 py-2.5 text-sm text-foreground">
            {appt.notes}
          </p>
        )}

        {canEdit && !isEditing && (
          <div className="flex flex-wrap gap-2 border-t border-line pt-3">
            {appt.status === 'PENDIENTE' && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void patchAppointment(appt.id, { status: 'CONFIRMADA' }, 'Cita confirmada.')}
                className="bz-press inline-flex min-h-11 cursor-pointer items-center rounded-full bg-foreground px-4 text-xs font-extrabold text-background disabled:opacity-40"
              >
                Confirmar
              </button>
            )}
            {(appt.status === 'PENDIENTE' || appt.status === 'CONFIRMADA') && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() =>
                  void patchAppointment(appt.id, { status: 'COMPLETADA' }, 'Cita marcada como completada.')
                }
                className="bz-tint bz-press inline-flex min-h-11 cursor-pointer items-center rounded-full px-4 text-xs font-bold disabled:opacity-40"
                style={{ '--c': '#5eead4' } as CSSProperties}
              >
                Completar
              </button>
            )}
            <button
              type="button"
              disabled={isBusy}
              onClick={() => openEdit(appt)}
              className="bz-press inline-flex min-h-11 cursor-pointer items-center rounded-full border border-line bg-surface px-4 text-xs font-bold text-foreground disabled:opacity-40"
            >
              Reagendar o editar
            </button>
            {appt.status !== 'NO_ASISTIO' && appt.status !== 'COMPLETADA' && appt.status !== 'CANCELADA' && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() =>
                  void patchAppointment(appt.id, { status: 'NO_ASISTIO' }, 'Cita marcada como no asistió.')
                }
                className="bz-press inline-flex min-h-11 cursor-pointer items-center rounded-full border border-line bg-surface px-4 text-xs font-bold text-muted hover:text-foreground disabled:opacity-40"
              >
                No asistió
              </button>
            )}
            {appt.status !== 'CANCELADA' && appt.status !== 'COMPLETADA' && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void patchAppointment(appt.id, { status: 'CANCELADA' }, 'Cita cancelada.')}
                className="bz-tint bz-press inline-flex min-h-11 cursor-pointer items-center rounded-full px-4 text-xs font-bold disabled:opacity-40"
                style={{ '--c': '#ff5fa2' } as CSSProperties}
              >
                Cancelar
              </button>
            )}
          </div>
        )}

        {canEdit && isEditing && (
          <div className="space-y-4 border-t border-line pt-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block space-y-1">
                <span className="block text-xs font-bold text-muted">Nueva fecha</span>
                <input
                  type="date"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="min-h-11 w-full rounded-[16px] border border-line bg-surface px-3.5 text-sm text-foreground focus:border-accent focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="block text-xs font-bold text-muted">Nueva hora</span>
                <input
                  type="time"
                  value={editTime}
                  onChange={(e) => setEditTime(e.target.value)}
                  className="min-h-11 w-full rounded-[16px] border border-line bg-surface px-3.5 text-sm text-foreground focus:border-accent focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="block text-xs font-bold text-muted">Estado</span>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as AppointmentStatus)}
                  className="min-h-11 w-full rounded-[16px] border border-line bg-surface px-3.5 text-sm text-foreground focus:border-accent focus:outline-none"
                >
                  {APPOINTMENT_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {APPOINTMENT_STATUS_LABELS[st]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="block text-xs font-bold text-muted">Persona que atiende</span>
                <select
                  value={editAssignedToId}
                  onChange={(e) => setEditAssignedToId(e.target.value)}
                  className="min-h-11 w-full rounded-[16px] border border-line bg-surface px-3.5 text-sm text-foreground focus:border-accent focus:outline-none"
                >
                  <option value="">Sin asignar</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="block text-xs font-bold text-muted">Servicio</span>
                <select
                  value={editOfferingId}
                  onChange={(e) => setEditOfferingId(e.target.value)}
                  className="min-h-11 w-full rounded-[16px] border border-line bg-surface px-3.5 text-sm text-foreground focus:border-accent focus:outline-none"
                >
                  <option value="">Cita general ({DEFAULT_APPOINTMENT_MINUTES} min)</option>
                  {offerings.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name} ({o.durationMinutes ?? DEFAULT_APPOINTMENT_MINUTES} min)
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="block text-xs font-bold text-muted">Notas</span>
                <textarea
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Detalles de la cita"
                  className="min-h-20 w-full rounded-[16px] border border-line bg-surface px-3.5 py-2 text-sm text-foreground focus:border-accent focus:outline-none"
                />
              </label>
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingId(null)}
                className="bz-press inline-flex min-h-11 cursor-pointer items-center rounded-full border border-line bg-surface px-4 text-sm font-bold text-foreground"
              >
                Descartar
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleSaveEdit(appt.id)}
                className="bz-press inline-flex min-h-12 cursor-pointer items-center rounded-full bg-foreground px-6 text-sm font-extrabold text-background disabled:opacity-40"
              >
                {isBusy ? 'Guardando...' : 'Guardar cambios'}
              </button>
            </div>
          </div>
        )}
      </article>
    )
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm text-muted">Horario del negocio ({timezone})</p>
          <h1 className="font-display text-[32px] font-extrabold leading-tight tracking-[-0.035em] text-foreground sm:text-[38px]">
            Agenda
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Programa citas por día o semana. El sistema evita empalmes de la misma persona.
          </p>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={() => {
              setShowCreate((v) => !v)
              setCreateDate(selectedDate)
              setFeedback(null)
            }}
            className={
              showCreate
                ? 'bz-press inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full border border-line bg-raised px-5 text-sm font-bold text-foreground'
                : 'bz-press inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-foreground px-6 text-sm font-extrabold text-background'
            }
          >
            {showCreate ? <X className="size-4" aria-hidden /> : <Plus className="size-4" aria-hidden />}
            {showCreate ? 'Cerrar formulario' : 'Nueva cita'}
          </button>
        )}
      </header>

      {feedback && (
        <div
          role="status"
          className="bz-tint rounded-[20px] px-4 py-3 text-sm font-semibold"
          style={
            {
              '--c': feedback.kind === 'ok' ? '#5eead4' : '#ff5fa2',
            } as CSSProperties
          }
        >
          {feedback.text}
        </div>
      )}

      {showCreate && canEdit && (
        <section className="bz-enter rounded-[28px] border border-line bg-surface/90 p-[18px] sm:p-6">
          <h2 className="font-display text-2xl font-extrabold text-foreground">Agendar nueva cita</h2>
          <p className="mt-1 text-sm text-muted">
            La duración se toma del servicio elegido (o {DEFAULT_APPOINTMENT_MINUTES} minutos si no tiene duración).
          </p>

          {contacts.length === 0 ? (
            <div className="mt-5 rounded-[22px] border border-dashed border-line bg-raised/50 px-6 py-10 text-center">
              <p className="font-display text-lg font-bold text-foreground">
                Primero registra un contacto
              </p>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-muted">
                Necesitas al menos un cliente en Contactos para poder agendarle una cita.
              </p>
              <Link
                href="/dashboard/contactos"
                className="bz-press mt-5 inline-flex min-h-12 items-center rounded-full bg-foreground px-6 text-sm font-extrabold text-background"
              >
                Ir a Contactos
              </Link>
            </div>
          ) : (
            <form onSubmit={handleCreateSubmit} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block space-y-1.5">
                  <span className="block text-sm font-bold text-foreground">Cliente</span>
                  <select
                    value={contactId}
                    onChange={(e) => setContactId(e.target.value)}
                    required
                    className={INPUT_CLASS}
                  >
                    {contacts.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name || c.companyName || formatContactHandle(c.phone)} ({formatContactHandle(c.phone)})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="block text-sm font-bold text-foreground">Servicio</span>
                  <select
                    value={offeringId}
                    onChange={(e) => setOfferingId(e.target.value)}
                    className={INPUT_CLASS}
                  >
                    <option value="">Cita general ({DEFAULT_APPOINTMENT_MINUTES} min)</option>
                    {offerings.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name} ({o.durationMinutes ?? DEFAULT_APPOINTMENT_MINUTES} min)
                      </option>
                    ))}
                  </select>
                  <span className="block text-xs text-muted">
                    Duración estimada: {selectedOffering?.durationMinutes ?? DEFAULT_APPOINTMENT_MINUTES} minutos.
                  </span>
                </label>

                <label className="block space-y-1.5">
                  <span className="block text-sm font-bold text-foreground">Fecha</span>
                  <input
                    type="date"
                    value={createDate}
                    onChange={(e) => setCreateDate(e.target.value)}
                    required
                    className={INPUT_CLASS}
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="block text-sm font-bold text-foreground">Hora ({timezone})</span>
                  <input
                    type="time"
                    value={createTime}
                    onChange={(e) => setCreateTime(e.target.value)}
                    required
                    className={INPUT_CLASS}
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="block text-sm font-bold text-foreground">Persona que atiende</span>
                  <select
                    value={assignedToId}
                    onChange={(e) => setAssignedToId(e.target.value)}
                    className={INPUT_CLASS}
                  >
                    <option value="">Sin asignar</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                  <span className="block text-xs text-muted">
                    No permitimos dos citas al mismo tiempo para la misma persona.
                  </span>
                </label>

                <label className="block space-y-1.5">
                  <span className="block text-sm font-bold text-foreground">Notas</span>
                  <textarea
                    value={createNotes}
                    onChange={(e) => setCreateNotes(e.target.value)}
                    placeholder="Motivo de la cita o indicaciones"
                    className={`${INPUT_CLASS} min-h-24`}
                  />
                </label>
              </div>

              <div className="flex flex-wrap justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="bz-press inline-flex min-h-12 cursor-pointer items-center rounded-full border border-line bg-raised px-5 text-sm font-bold text-foreground"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submittingCreate}
                  className="bz-press inline-flex min-h-12 cursor-pointer items-center rounded-full bg-foreground px-6 text-sm font-extrabold text-background disabled:opacity-40"
                >
                  {submittingCreate ? 'Agendando...' : 'Guardar cita'}
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* Navegación y filtros */}
      <section className="space-y-4 rounded-[28px] border border-line bg-surface/90 p-[18px]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-full border border-line bg-raised p-1">
            <button
              type="button"
              onClick={() => setView('day')}
              className={`bz-press min-h-11 cursor-pointer rounded-full px-4 text-xs font-bold transition-colors ${
                view === 'day' ? 'bg-foreground text-background' : 'text-muted hover:text-foreground'
              }`}
            >
              Vista por día
            </button>
            <button
              type="button"
              onClick={() => setView('week')}
              className={`bz-press min-h-11 cursor-pointer rounded-full px-4 text-xs font-bold transition-colors ${
                view === 'week' ? 'bg-foreground text-background' : 'text-muted hover:text-foreground'
              }`}
            >
              Vista por semana
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleNavigate(-1)}
              disabled={loadingRange}
              aria-label="Anterior"
              className="bz-press inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-full border border-line bg-raised px-3.5 text-xs font-bold text-foreground disabled:opacity-40"
            >
              <ChevronLeft className="size-4" aria-hidden />
              Anterior
            </button>
            <button
              type="button"
              onClick={handleGoToday}
              disabled={loadingRange}
              className="bz-press inline-flex min-h-11 cursor-pointer items-center rounded-full border border-line bg-raised px-4 text-xs font-bold text-foreground disabled:opacity-40"
            >
              Hoy
            </button>
            <button
              type="button"
              onClick={() => handleNavigate(1)}
              disabled={loadingRange}
              aria-label="Siguiente"
              className="bz-press inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-full border border-line bg-raised px-3.5 text-xs font-bold text-foreground disabled:opacity-40"
            >
              Siguiente
              <ChevronRight className="size-4" aria-hidden />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="block text-xs font-bold text-muted">Ir a fecha</span>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => handleChangeDate(e.target.value)}
              className={INPUT_CLASS}
            />
          </label>

          <label className="block space-y-1.5">
            <span className="block text-xs font-bold text-muted">Filtrar por persona</span>
            <select
              value={memberFilter}
              onChange={(e) => setMemberFilter(e.target.value)}
              className={INPUT_CLASS}
            >
              <option value="TODOS">Todo el equipo</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {/* Vista por día */}
      {view === 'day' && (
        <section className="space-y-4 rounded-[28px] border border-line bg-surface/90 p-[18px] sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-2xl font-extrabold text-foreground">
              {formatDayHeading(selectedDate, timezone)}
            </h2>
            <span
              className="bz-tint rounded-full px-3.5 py-1 text-xs font-bold"
              style={{ '--c': '#b9a4ff' } as CSSProperties}
            >
              {loadingRange
                ? 'Actualizando...'
                : `${dayAppointments.length} ${dayAppointments.length === 1 ? 'cita' : 'citas'}`}
            </span>
          </div>

          {dayAppointments.length === 0 ? (
            <div className="rounded-[24px] border border-dashed border-line bg-raised/50 px-6 py-12 text-center">
              <div
                className="bz-tint mx-auto mb-3 grid size-12 place-items-center rounded-[18px]"
                style={{ '--c': '#5eead4' } as CSSProperties}
              >
                <CalendarDays className="size-6" aria-hidden />
              </div>
              <p className="font-display text-lg font-extrabold text-foreground">
                No hay citas para este día
              </p>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-muted">
                Selecciona otra fecha o agenda una nueva cita para mantener tu calendario al día.
              </p>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => {
                    setCreateDate(selectedDate)
                    setShowCreate(true)
                  }}
                  className="bz-press mt-5 inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-foreground px-6 text-sm font-extrabold text-background"
                >
                  <Plus className="size-4" aria-hidden />
                  Agendar cita este día
                </button>
              )}
            </div>
          ) : (
            <div className="bz-stagger space-y-3">{dayAppointments.map(renderAppointmentCard)}</div>
          )}
        </section>
      )}

      {/* Vista por semana */}
      {view === 'week' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-2xl font-extrabold text-foreground">
              Semana del {formatShortDay(weekDays[0], timezone).dayMonth} al{' '}
              {formatShortDay(weekDays[6], timezone).dayMonth}
            </h2>
            <span
              className="bz-tint rounded-full px-3.5 py-1 text-xs font-bold"
              style={{ '--c': '#b9a4ff' } as CSSProperties}
            >
              {loadingRange
                ? 'Actualizando...'
                : `${visibleAppointments.length} ${visibleAppointments.length === 1 ? 'cita' : 'citas'}`}
            </span>
          </div>

          <div className="bz-stagger grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {weekDays.map((dayKey) => {
              const list = appointmentsByDay.get(dayKey) ?? []
              const { weekday, dayMonth } = formatShortDay(dayKey, timezone)
              const isToday = dayKey === initialTodayKey
              const isSelected = dayKey === selectedDate

              return (
                <section
                  key={dayKey}
                  className={`space-y-3 rounded-[28px] border bg-surface/90 p-[18px] ${
                    isSelected ? 'border-accent' : 'border-line'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
                    <div>
                      <p className="font-display text-base font-extrabold text-foreground">
                        {weekday} {dayMonth}
                      </p>
                      {isToday && (
                        <span
                          className="bz-tint mt-1 inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                          style={{ '--c': '#eba463' } as CSSProperties}
                        >
                          Hoy
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDate(dayKey)
                        setView('day')
                      }}
                      className="bz-press inline-flex min-h-11 cursor-pointer items-center rounded-full border border-line bg-raised px-3.5 text-xs font-bold text-foreground"
                    >
                      Ver día ({list.length})
                    </button>
                  </div>

                  {list.length === 0 ? (
                    <p className="py-5 text-center text-sm text-muted">Sin citas</p>
                  ) : (
                    <div className="space-y-2">
                      {list.map((appt) => (
                        <div
                          key={appt.id}
                          className="rounded-[18px] border border-line bg-raised p-3 text-sm"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-display font-bold tabular-nums text-accent">
                              {formatTimeRange(appt.startsAt, appt.endsAt, timezone)}
                            </span>
                            <span
                              className="bz-tint rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                              style={{ '--c': APPT_STATUS_COLORS[appt.status] } as CSSProperties}
                            >
                              {APPOINTMENT_STATUS_LABELS[appt.status]}
                            </span>
                          </div>
                          <p className="mt-1 font-bold text-foreground">
                            {appt.contact.name || appt.contact.companyName || formatContactHandle(appt.contact.phone)}
                          </p>
                          <p className="mt-0.5 text-xs text-muted">
                            {appt.offering ? appt.offering.name : 'Cita general'}
                            {appt.assignedTo ? ` · ${appt.assignedTo.name}` : ''}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
