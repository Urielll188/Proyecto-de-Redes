import { ThinkingLevel } from '@google/genai'

/**
 * Gemini a veces se queda "pensando" minutos (medimos 4 min analizando una foto de 9 libros).
 * Cada intento con un modelo tiene su propio límite, y entre todos no pasan de `totalMs`:
 * así nadie se queda esperando para siempre y, al vencerse, se devuelven los créditos.
 */
export interface AiTimeLimits {
  perAttemptMs: number
  totalMs: number
}

export const AI_LIMITS = {
  /** Fotos de productos: más pesado. */
  vision: { perAttemptMs: 45_000, totalMs: 80_000 },
  /** Respuesta a un cliente en WhatsApp/Messenger o en el chat del asistente: tiene que ser rápida. */
  reply: { perAttemptMs: 14_000, totalMs: 45_000 },
  /** Textos largos (plan, entrevista, grupos). */
  text: { perAttemptMs: 30_000, totalMs: 80_000 },
} satisfies Record<string, AiTimeLimits>

/** Señal para el siguiente intento, o null si ya no queda tiempo para intentarlo. */
export function nextAttemptSignal(startedAt: number, limits: AiTimeLimits, now = Date.now()): AbortSignal | null {
  const left = limits.totalMs - (now - startedAt)
  if (left < 3_000) return null
  return AbortSignal.timeout(Math.min(limits.perAttemptMs, left))
}

/** Pensamiento bajo: mismos 9 libros reconocidos y de 38 s a 6 s en nuestra prueba. */
export const FAST_THINKING = { thinkingLevel: ThinkingLevel.LOW }

/**
 * Modelos de texto en orden de preferencia (medido el 2026-12-06): gemini-3.5-flash a veces
 * contesta "saturado" (503) y gemini-flash-latest se quedaba colgado 40 s; las versiones lite
 * contestan en menos de 1 s. Usar siempre esta lista en lugar de una propia.
 */
export const GEMINI_TEXT_MODELS = ['gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-flash-lite-latest']
