/**
 * Utilidades de fechas y horarios usando la zona horaria IANA del negocio
 * (sin dependencias externas, basado en Intl.DateTimeFormat).
 */

const DATE_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const TIME_RE = /^(\d{2}):(\d{2})$/

export function isValidTimezone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone }).format(new Date())
    return true
  } catch {
    return false
  }
}

export function safeTimezone(timeZone: string | null | undefined): string {
  if (timeZone && isValidTimezone(timeZone)) return timeZone
  return 'America/Mexico_City'
}

function getZonedParts(date: Date, timeZone: string) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTimezone(timeZone),
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  })

  const parts = formatter.formatToParts(date)
  const map: Record<string, string> = {}
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = part.value
    }
  }

  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(map.hour === '24' ? '0' : map.hour),
    minute: Number(map.minute),
    second: Number(map.second),
  }
}

/** Devuelve "YYYY-MM-DD" en la zona horaria del negocio. */
export function getDateKeyInTimezone(date: Date, timeZone: string): string {
  const p = getZonedParts(date, timeZone)
  return `${String(p.year).padStart(4, '0')}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`
}

/** Devuelve "HH:MM" (24h) en la zona horaria del negocio. */
export function getTimeInTimezone(date: Date, timeZone: string): string {
  const p = getZonedParts(date, timeZone)
  return `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`
}

/** Suma o resta días calendario a una clave "YYYY-MM-DD". */
export function addDaysToDateKey(dateKey: string, days: number): string {
  const match = DATE_KEY_RE.exec(dateKey)
  if (!match) {
    throw new Error('Fecha inválida. Usa el formato AAAA-MM-DD.')
  }
  const d = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + days))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`
}

/** Devuelve el lunes de la semana a la que pertenece dateKey ("YYYY-MM-DD"). */
export function getMondayDateKey(dateKey: string): string {
  const match = DATE_KEY_RE.exec(dateKey)
  if (!match) {
    throw new Error('Fecha inválida. Usa el formato AAAA-MM-DD.')
  }
  const d = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
  // getUTCDay: 0 = domingo, 1 = lunes ... 6 = sábado
  const day = d.getUTCDay()
  const diffToMonday = day === 0 ? -6 : 1 - day
  return addDaysToDateKey(dateKey, diffToMonday)
}

/**
 * Convierte una fecha ("YYYY-MM-DD") y hora ("HH:MM") locales en `timeZone`
 * al instante UTC exacto correspondiente.
 */
export function zonedDateTimeToUtc(dateKey: string, timeStr: string, timeZone: string): Date {
  const dateMatch = DATE_KEY_RE.exec(dateKey)
  const timeMatch = TIME_RE.exec(timeStr)
  if (!dateMatch || !timeMatch) {
    throw new Error('Fecha u hora inválida.')
  }

  const year = Number(dateMatch[1])
  const month = Number(dateMatch[2])
  const day = Number(dateMatch[3])
  const hour = Number(timeMatch[1])
  const minute = Number(timeMatch[2])

  if (month < 1 || month > 12 || day < 1 || day > 31 || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    throw new Error('La fecha o la hora está fuera de rango.')
  }

  const tz = safeTimezone(timeZone)
  const targetAsUtcMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0)

  // Dos iteraciones para resolver con exactitud incluso alrededor de cambios de horario (DST)
  let candidateMs = targetAsUtcMs
  for (let i = 0; i < 2; i += 1) {
    const p = getZonedParts(new Date(candidateMs), tz)
    const renderedAsUtcMs = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second, 0)
    const offsetMs = renderedAsUtcMs - candidateMs
    candidateMs = targetAsUtcMs - offsetMs
  }

  return new Date(candidateMs)
}

/** Límites [start, end) en UTC de un día completo en `timeZone`. */
export function getDayRangeUtc(dateKey: string, timeZone: string): { start: Date; end: Date } {
  const start = zonedDateTimeToUtc(dateKey, '00:00', timeZone)
  const end = zonedDateTimeToUtc(addDaysToDateKey(dateKey, 1), '00:00', timeZone)
  return { start, end }
}

/** Límites [start, end) en UTC de una semana (lunes a domingo) en `timeZone`. */
export function getWeekRangeUtc(
  dateKey: string,
  timeZone: string
): { start: Date; end: Date; mondayKey: string; days: string[] } {
  const mondayKey = getMondayDateKey(dateKey)
  const days = Array.from({ length: 7 }, (_, i) => addDaysToDateKey(mondayKey, i))
  const start = zonedDateTimeToUtc(mondayKey, '00:00', timeZone)
  const end = zonedDateTimeToUtc(addDaysToDateKey(mondayKey, 7), '00:00', timeZone)
  return { start, end, mondayKey, days }
}
