import { describe, expect, it } from 'vitest'
import { generateJsonHedged } from './hedged-json'

type Behavior = { delay: number; text?: string; fail?: boolean }

function fakeClient(plan: Record<string, Behavior>, calls: string[]) {
  return {
    models: {
      generateContent: ({ model, config }: { model: string; config: { abortSignal: AbortSignal } }) => {
        calls.push(model)
        const b = plan[model]
        return new Promise((resolve, reject) => {
          const t = setTimeout(() => (b.fail ? reject(new Error(`${model} 503`)) : resolve({ text: b.text })), b.delay)
          config.abortSignal.addEventListener('abort', () => {
            clearTimeout(t)
            reject(new Error('aborted'))
          })
        })
      },
    },
  } as never
}

const limits = { perAttemptMs: 2_000, totalMs: 3_000 }

describe('generateJsonHedged', () => {
  it('si el primer modelo se traba, contesta el segundo sin esperar al límite', async () => {
    const calls: string[] = []
    const t0 = Date.now()
    const text = await generateJsonHedged({
      prompt: 'x',
      schema: {},
      limits,
      hedgeAfterMs: 50,
      models: ['lento', 'rapido'],
      client: fakeClient({ lento: { delay: 5_000, text: '{"a":1}' }, rapido: { delay: 20, text: '{"a":2}' } }, calls),
    })
    expect(JSON.parse(text)).toEqual({ a: 2 })
    expect(Date.now() - t0).toBeLessThan(500)
    expect(calls).toEqual(['lento', 'rapido'])
  })

  it('si el primero falla rápido (503), pasa al siguiente de inmediato', async () => {
    const calls: string[] = []
    const text = await generateJsonHedged({
      prompt: 'x',
      schema: {},
      limits,
      hedgeAfterMs: 1_000,
      models: ['saturado', 'bueno'],
      client: fakeClient({ saturado: { delay: 5, fail: true }, bueno: { delay: 10, text: '{"ok":true}' } }, calls),
    })
    expect(JSON.parse(text)).toEqual({ ok: true })
  })

  it('si todos fallan, avisa con error', async () => {
    await expect(
      generateJsonHedged({
        prompt: 'x',
        schema: {},
        limits,
        hedgeAfterMs: 10,
        models: ['a', 'b'],
        client: fakeClient({ a: { delay: 5, fail: true }, b: { delay: 5, fail: true } }, []),
      })
    ).rejects.toThrow('503')
  })

  it('ignora un JSON roto y espera al siguiente modelo', async () => {
    const text = await generateJsonHedged({
      prompt: 'x',
      schema: {},
      limits,
      hedgeAfterMs: 10,
      models: ['roto', 'bien'],
      client: fakeClient({ roto: { delay: 5, text: '{no' }, bien: { delay: 30, text: '{"b":1}' } }, []),
    })
    expect(JSON.parse(text)).toEqual({ b: 1 })
  })
})
