import { GoogleGenAI } from '@google/genai'
import { AI_LIMITS, FAST_THINKING, GEMINI_TEXT_MODELS, type AiTimeLimits } from '@/lib/ai/time-limit'

/**
 * Pide un JSON a Gemini sin dejar esperando a la persona.
 * Empieza con el primer modelo; si a los `hedgeAfterMs` no ha contestado (o falló), lanza el
 * siguiente en paralelo, y así sucesivamente. Gana la primera respuesta válida; las demás se cancelan.
 * Medido el 2026-12-06: gemini-3.5-flash a veces tarda más de 14 s o responde 503, y la lite contesta en 1 s.
 */
export async function generateJsonHedged(params: {
  prompt: string
  schema: object
  temperature?: number
  limits?: AiTimeLimits
  hedgeAfterMs?: number
  models?: readonly string[]
  /** Para pruebas. */
  client?: Pick<GoogleGenAI, 'models'>
}): Promise<string> {
  const limits = params.limits ?? AI_LIMITS.reply
  const hedgeAfterMs = params.hedgeAfterMs ?? 4_000
  const models = params.models ?? GEMINI_TEXT_MODELS
  const client =
    params.client ??
    (() => {
      const apiKey = process.env.GEMINI_API_KEY
      if (!apiKey) throw new Error('Falta GEMINI_API_KEY')
      return new GoogleGenAI({ apiKey })
    })()

  const controllers: AbortController[] = []
  const total = AbortSignal.timeout(limits.totalMs)

  return new Promise<string>((resolve, reject) => {
    let next = 0
    let running = 0
    let done = false
    let lastError: unknown = new Error('La IA no respondió a tiempo.')
    let timer: ReturnType<typeof setTimeout> | null = null

    const finish = (fn: () => void) => {
      if (done) return
      done = true
      if (timer) clearTimeout(timer)
      controllers.forEach((c) => c.abort())
      fn()
    }

    const launch = () => {
      if (done || next >= models.length) return
      const model = models[next++]
      const controller = new AbortController()
      controllers.push(controller)
      running++
      const abortSignal = AbortSignal.any([controller.signal, total, AbortSignal.timeout(limits.perAttemptMs)])
      if (timer) clearTimeout(timer)
      timer = setTimeout(launch, hedgeAfterMs)

      client.models
        .generateContent({
          model,
          contents: params.prompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema: params.schema,
            temperature: params.temperature ?? 0.4,
            thinkingConfig: FAST_THINKING,
            abortSignal,
          },
        })
        .then((res) => {
          const text = res.text
          if (!text) throw new Error(`${model} no devolvió texto`)
          JSON.parse(text)
          finish(() => resolve(text))
        })
        .catch((err) => {
          lastError = err
          running--
          if (done) return
          if (next < models.length) launch() // falló rápido (p. ej. 503): pasa al siguiente sin esperar
          else if (running === 0) finish(() => reject(lastError))
        })
    }

    total.addEventListener('abort', () => finish(() => reject(lastError)), { once: true })
    launch()
  })
}
