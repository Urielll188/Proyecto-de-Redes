import { describe, expect, it } from 'vitest'
import { nextAttemptSignal } from './time-limit'

describe('límite de tiempo de la IA', () => {
  const limits = { perAttemptMs: 45_000, totalMs: 80_000 }

  it('da señal mientras queda tiempo y deja de intentar cuando se acaba', () => {
    expect(nextAttemptSignal(0, limits, 0)).toBeInstanceOf(AbortSignal)
    expect(nextAttemptSignal(0, limits, 76_000)).toBeInstanceOf(AbortSignal)
    expect(nextAttemptSignal(0, limits, 78_000)).toBeNull()
    expect(nextAttemptSignal(0, limits, 90_000)).toBeNull()
  })

  it('corta el intento al vencerse el plazo', async () => {
    const signal = nextAttemptSignal(Date.now(), { perAttemptMs: 50, totalMs: 10_000 })!
    expect(signal.aborted).toBe(false)
    await new Promise((r) => setTimeout(r, 120))
    expect(signal.aborted).toBe(true)
  })
})
