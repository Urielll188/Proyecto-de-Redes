/**
 * Pruebas de integración de Ficha del negocio + Estrategia de ventas.
 * Nunca llama a Gemini real (usa generador falso inyectable).
 */
import { PrismaClient } from '@prisma/client'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { createBusiness } from '@/lib/business/service'
import { chargeCredits, NO_CREDITS_MESSAGE, refundCredits, type Charge } from '@/lib/billing/ai-credits'
import { buildSalesPrompt } from '@/lib/ai/sales-agent'
import { runBusinessInterviewTurn } from '@/lib/profile/business-interview'
import {
  extractSavedInterview,
  extractBusinessFicha,
  extractBusinessStrategy,
} from '@/lib/profile/business-profile-schema'

const url = process.env.TEST_DATABASE_URL
const db = url ? new PrismaClient({ datasources: { db: { url } } }) : null

describe.skipIf(!db)('Ficha del negocio y Estrategia de ventas (integración)', () => {
  const tag = `ficha-${Date.now()}`

  afterAll(async () => {
    await db!.creditTransaction.deleteMany({ where: { business: { name: { startsWith: tag } } } })
    await db!.business.deleteMany({ where: { name: { startsWith: tag } } })
    await db!.user.deleteMany({ where: { email: { startsWith: tag } } })
    await db!.$disconnect()
  })

  it('pregunta gratis guardando cada dato, conserva lo anterior y al terminar cobra 1 crédito y guarda la estrategia', async () => {
    const owner = await db!.user.create({
      data: { email: `${tag}-owner@x.com`, supabaseAuthId: `${tag}-owner`, name: 'Sofía Librera' },
    })
    const biz = await createBusiness(db!, owner.id, {
      name: `${tag} Libros Tlaxcala`,
      nicheKey: 'tienda',
    })

    await db!.business.update({
      where: { id: biz.id },
      data: {
        creditsBalance: 4,
        settings: { existingKey: 'mantener-intacto' },
      },
    })

    let charge: Charge | null = null
    const deps = {
      charge: async (cost: number) => {
        charge = { businessId: biz.id, userId: owner.id, cost, description: 'Entrevista negocio' }
        const ok = await chargeCredits(db!, charge)
        return ok ? ({ ok: true } as const) : ({ ok: false, error: NO_CREDITS_MESSAGE, status: 402 } as const)
      },
      refund: async () => {
        if (charge) await refundCredits(db!, charge)
      },
    }

    // Respuesta 1: la IA resume un tema con más de 600 letras (antes esto rompía la entrevista).
    const first = await runBusinessInterviewTurn(
      db!,
      biz.id,
      { message: 'Vendo libros usados y nuevos en Tlaxcala y Puebla.', history: [] },
      {
        ...deps,
        answerWithAi: vi.fn().mockResolvedValue({
          reply: '¡Qué bien! ¿Cómo entregas tus pedidos?',
          ficha: {
            whatWeSell: 'Libros nuevos y usados seleccionados. ' + 'Novelas, clásicos y textos universitarios. '.repeat(20),
            zone: 'Tlaxcala y Puebla',
          },
          newFacts: ['Los precios van de 60 a 350 pesos'],
          pending: ['Cómo entrega', 'Formas de pago'],
          ready: false,
        }),
      }
    )
    expect(first.completed).toBe(false)
    expect(first.pending).toHaveLength(2)
    expect(first.creditsBalance).toBe(4) // preguntar es gratis

    // Respuesta 2: la IA olvida un tema que ya tenía; no se pierde.
    const history = [
      { role: 'assistant' as const, text: 'Para empezar, ¿qué vendes?' },
      { role: 'owner' as const, text: 'Vendo libros usados y nuevos en Tlaxcala y Puebla.' },
      { role: 'assistant' as const, text: first.reply },
    ]
    const second = await runBusinessInterviewTurn(
      db!,
      biz.id,
      { message: 'En el centro o por paquetería en 2-3 días; efectivo y transferencia; 10am a 8pm.', history },
      {
        ...deps,
        answerWithAi: vi.fn().mockResolvedValue({
          reply: 'Ya tengo lo necesario. Pulsa Terminar.',
          ficha: {
            whatWeSell: '',
            targetAudience: 'Personas lectoras y estudiantes universitarios',
            delivery: 'Entrega en el centro o paquetería en 2-3 días',
            paymentMethods: 'Efectivo y transferencia bancaria',
            schedule: 'Lunes a sábado de 10:00 a 20:00',
            differentiator: 'Cada libro se revisa hoja por hoja antes de venderse',
            policies: 'Apartados por 48 horas con $50 MXN; cambios dentro de 3 días',
          },
          newFacts: ['Envío por paquetería: 120 pesos a todo México'],
          pending: [],
          ready: true,
        }),
      }
    )
    expect(second.ready).toBe(true)
    expect(second.ficha.whatWeSell).toContain('Libros nuevos y usados')
    expect(second.ficha.zone).toBe('Tlaxcala y Puebla')
    expect(second.ficha.extras).toEqual([
      'Los precios van de 60 a 350 pesos',
      'Envío por paquetería: 120 pesos a todo México',
    ])

    // Se guardó a medio camino: se puede retomar.
    const mid = await db!.business.findUniqueOrThrow({ where: { id: biz.id } })
    expect(extractSavedInterview(mid.settings)?.history).toHaveLength(5)
    expect(extractBusinessFicha(mid.settings)?.delivery).toBe('Entrega en el centro o paquetería en 2-3 días')

    const res = await runBusinessInterviewTurn(
      db!,
      biz.id,
      { mode: 'finish', history },
      {
        ...deps,
        finishWithAi: vi.fn().mockResolvedValue({
          description:
            'Librería independiente en Tlaxcala y Puebla especializada en libros nuevos y usados revisados hoja por hoja, con entregas locales y envíos nacionales.',
          tone: 'Cálido, lector y confiable; recomienda títulos con honestidad sobre el estado de cada ejemplar.',
          serviceAreas: ['Tlaxcala', 'Puebla'],
          estrategia: {
            idealCustomer: 'Estudiantes universitarios y lectores jóvenes en Tlaxcala y Puebla que buscan buenos libros a precio justo.',
            whereToFindThem: [
              'Facebook Marketplace por título y autor',
              'Grupos locales de Facebook de universidades y lectura',
            ],
            readyMessages: [
              { channel: 'Facebook Marketplace', title: 'Lote de clásicos', message: 'Llegaron libros en excelente estado.' },
              { channel: 'Estados de WhatsApp', title: 'Novedades', message: 'Hoy abrimos caja nueva de novelas.' },
              { channel: 'Grupos universitarios', title: 'Semestre', message: 'Lecturas de carrera sin pagar de más.' },
            ],
            bundleAndPriceIdeas: ['Paquete 3 libros por $390 MXN'],
            metricsToTrack: ['Mensajes recibidos por día'],
          },
        }),
      }
    )

    expect(res.completed).toBe(true)
    expect(res.progress).toBe(8)
    expect(res.creditsBalance).toBe(3)
    expect(res.estrategia?.readyMessages).toHaveLength(3)

    const reloaded = await db!.business.findUniqueOrThrow({ where: { id: biz.id } })
    expect(reloaded.description).toContain('hoja por hoja')
    expect(reloaded.tone).toContain('Cálido')
    expect(reloaded.serviceAreas).toEqual(['Tlaxcala', 'Puebla'])

    // Conservó llaves previas en settings
    const settingsObj = reloaded.settings as Record<string, unknown>
    expect(settingsObj.existingKey).toBe('mantener-intacto')
    expect(extractSavedInterview(reloaded.settings)?.finished).toBe(true)

    const ficha = extractBusinessFicha(reloaded.settings)
    const estrategia = extractBusinessStrategy(reloaded.settings)
    expect(ficha?.delivery).toBe('Entrega en el centro o paquetería en 2-3 días')
    expect(ficha?.paymentMethods).toBe('Efectivo y transferencia bancaria')
    expect(ficha?.schedule).toBe('Lunes a sábado de 10:00 a 20:00')
    expect(estrategia?.whereToFindThem.some((c) => c.includes('Marketplace'))).toBe(true)

    // Verifica que buildSalesPrompt incluye entregas, pagos y horario de settings.ficha
    const prompt = buildSalesPrompt(
      {
        name: reloaded.name,
        nicheKey: reloaded.nicheKey,
        description: reloaded.description,
        tone: reloaded.tone,
        serviceAreas: reloaded.serviceAreas,
        currency: reloaded.currency,
        ficha,
      },
      [],
      [{ from: 'cliente', text: '¿En qué horario entregan y aceptan transferencia?' }],
      null
    )
    expect(prompt).toContain('Entrega en el centro o paquetería en 2-3 días')
    expect(prompt).toContain('Efectivo y transferencia bancaria')
    expect(prompt).toContain('Lunes a sábado de 10:00 a 20:00')
    expect(prompt).toContain('Envío por paquetería: 120 pesos a todo México')
  })

  it('sin créditos no empieza, aunque preguntar sea gratis', async () => {
    const owner = await db!.user.create({ data: { email: `${tag}-o3@x.com`, supabaseAuthId: `${tag}-o3` } })
    const biz = await createBusiness(db!, owner.id, { name: `${tag} Sin creditos`, nicheKey: 'tienda' })
    await db!.business.update({ where: { id: biz.id }, data: { creditsBalance: 0 } })
    const answerWithAi = vi.fn()
    await expect(
      runBusinessInterviewTurn(db!, biz.id, { message: 'Vendo libros' }, {
        charge: async () => ({ ok: true }),
        refund: async () => {},
        answerWithAi,
      })
    ).rejects.toMatchObject({ code: 'NO_CREDITS', status: 402 })
    expect(answerWithAi).not.toHaveBeenCalled()
  })

  it('reembolsa el crédito si falla la IA al crear la estrategia', async () => {
    const owner = await db!.user.create({
      data: { email: `${tag}-o2@x.com`, supabaseAuthId: `${tag}-o2` },
    })
    const biz = await createBusiness(db!, owner.id, { name: `${tag} Error IA`, nicheKey: 'tienda' })
    await db!.business.update({
      where: { id: biz.id },
      data: { creditsBalance: 2, settings: { ficha: { whatWeSell: 'Libros usados' } } },
    })

    let charge: Charge | null = null
    await expect(
      runBusinessInterviewTurn(
        db!,
        biz.id,
        { mode: 'finish' },
        {
          charge: async (cost) => {
            charge = { businessId: biz.id, userId: owner.id, cost, description: 'Entrevista' }
            const ok = await chargeCredits(db!, charge)
            return ok ? { ok: true } : { ok: false, error: NO_CREDITS_MESSAGE, status: 402 }
          },
          refund: async () => {
            if (charge) await refundCredits(db!, charge)
          },
          finishWithAi: vi.fn().mockRejectedValue(new Error('Timeout')),
        }
      )
    ).rejects.toMatchObject({ code: 'AI_ERROR', status: 502 })

    const after = await db!.business.findUniqueOrThrow({
      where: { id: biz.id },
      select: { creditsBalance: true },
    })
    expect(after.creditsBalance).toBe(2)
  })
})
