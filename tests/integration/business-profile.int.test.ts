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

  it('guarda description, tone, settings.ficha y settings.estrategia conservando otros ajustes y nutre buildSalesPrompt', async () => {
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
    const res = await runBusinessInterviewTurn(
      db!,
      biz.id,
      {
        message:
          'Vendo libros usados y nuevos a personas y estudiantes en Tlaxcala y Puebla; entrego en el centro o por paquetería en 2-3 días; acepto efectivo y transferencia; atiendo de 10am a 8pm; reviso cada libro hoja por hoja; aparto 48h con 50 pesos.',
        history: [],
        draftFicha: {
          whatWeSell: '',
          targetAudience: '',
          zone: '',
          delivery: '',
          paymentMethods: '',
          schedule: '',
          differentiator: '',
          policies: '',
        },
      },
      {
        charge: async (cost) => {
          charge = { businessId: biz.id, userId: owner.id, cost, description: 'Entrevista negocio' }
          const ok = await chargeCredits(db!, charge)
          return ok ? { ok: true } : { ok: false, error: NO_CREDITS_MESSAGE, status: 402 }
        },
        refund: async () => {
          if (charge) await refundCredits(db!, charge)
        },
        generateWithAi: vi.fn().mockResolvedValue({
          reply: 'Perfecto, ya tengo los 8 temas completos y generé tu estrategia de ventas.',
          completed: true,
          ficha: {
            whatWeSell: 'Libros nuevos y usados seleccionados',
            targetAudience: 'Personas lectoras y estudiantes universitarios',
            zone: 'Tlaxcala y Puebla',
            delivery: 'Entrega en el centro o paquetería en 2-3 días',
            paymentMethods: 'Efectivo y transferencia bancaria',
            schedule: 'Lunes a sábado de 10:00 a 20:00',
            differentiator: 'Cada libro se revisa hoja por hoja antes de venderse',
            policies: 'Apartados por 48 horas con $50 MXN; cambios dentro de 3 días',
          },
          description:
            'Librería independiente en Tlaxcala y Puebla especializada en libros nuevos y usados revisados hoja por hoja, con entregas locales y envíos nacionales.',
          tone: 'Cálido, lector y confiable; recomienda títulos con honestidad sobre el estado de cada ejemplar.',
          serviceAreas: ['Tlaxcala', 'Puebla'],
          estrategia: {
            idealCustomer: 'Estudiantes universitarios y lectores jóvenes en Tlaxcala y Puebla que buscan buenos libros a precio justo.',
            whereToFindThem: [
              'Facebook Marketplace por título y autor',
              'Grupos locales de Facebook de universidades y lectura',
              'Estados de WhatsApp diarios con lotes nuevos',
              'Videos cortos en TikTok e Instagram mostrando joyas del lote',
            ],
            readyMessages: [
              {
                channel: 'Facebook Marketplace',
                title: 'Lote de clásicos revisados',
                message: 'Llegaron libros nuevos y usados en excelente estado en Tlaxcala. Pídeme la lista por WhatsApp.',
              },
              {
                channel: 'Estados de WhatsApp',
                title: 'Novedades del día',
                message: 'Hoy abrimos caja nueva de novelas y literatura universitaria. Aparta el tuyo con $50.',
              },
              {
                channel: 'Grupos universitarios',
                title: 'Libros para el semestre',
                message: '¿Buscas lecturas de carrera sin pagar de más? Entregamos en el centro o enviamos.',
              },
            ],
            bundleAndPriceIdeas: ['Paquete 3 libros por $390 MXN', 'Envío gratis a partir de $500 MXN'],
            metricsToTrack: ['Mensajes recibidos por día', 'Libros apartados vs pagados'],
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
  })

  it('reembolsa el crédito si falla la entrevista con IA', async () => {
    const owner = await db!.user.create({
      data: { email: `${tag}-o2@x.com`, supabaseAuthId: `${tag}-o2` },
    })
    const biz = await createBusiness(db!, owner.id, { name: `${tag} Error IA`, nicheKey: 'tienda' })
    await db!.business.update({ where: { id: biz.id }, data: { creditsBalance: 2 } })

    let charge: Charge | null = null
    await expect(
      runBusinessInterviewTurn(
        db!,
        biz.id,
        { message: 'Vendo libros' },
        {
          charge: async (cost) => {
            charge = { businessId: biz.id, userId: owner.id, cost, description: 'Entrevista' }
            const ok = await chargeCredits(db!, charge)
            return ok ? { ok: true } : { ok: false, error: NO_CREDITS_MESSAGE, status: 402 }
          },
          refund: async () => {
            if (charge) await refundCredits(db!, charge)
          },
          generateWithAi: vi.fn().mockRejectedValue(new Error('Timeout')),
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
