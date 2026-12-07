/**
 * Pruebas de integración del Probador de la vendedora.
 * Nunca llaman a Gemini real (la generación se simula con `deps.generate`).
 */
import { PrismaClient } from '@prisma/client'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { createBusiness } from '@/lib/business/service'
import { createOffering } from '@/lib/catalog/offerings'
import { chargeCredits, NO_CREDITS_MESSAGE, refundCredits, type Charge } from '@/lib/billing/ai-credits'
import {
  buildStarterExamples,
  executeSalesLabTurn,
  SALES_LAB_CHARGE_DESCRIPTION,
  SALES_LAB_COST,
} from '@/lib/sales-lab/sales-lab'

const url = process.env.TEST_DATABASE_URL
const db = url ? new PrismaClient({ datasources: { db: { url } } }) : null

describe.skipIf(!db)('Probador de la vendedora (integración)', () => {
  const tag = `lab-${Date.now()}`

  afterAll(async () => {
    await db!.creditTransaction.deleteMany({ where: { business: { name: { startsWith: tag } } } })
    await db!.offering.deleteMany({ where: { business: { name: { startsWith: tag } } } })
    await db!.business.deleteMany({ where: { name: { startsWith: tag } } })
    await db!.user.deleteMany({ where: { email: { startsWith: tag } } })
    await db!.$disconnect()
  })

  it('usa el catálogo real del negocio, cobra 1 crédito y no crea contactos ni mensajes en la base', async () => {
    const owner = await db!.user.create({
      data: { email: `${tag}-owner@x.com`, supabaseAuthId: `${tag}-owner`, name: 'Hugo Dueño' },
    })
    const biz = await createBusiness(db!, owner.id, {
      name: `${tag} Mallas del Centro`,
      nicheKey: 'distribuidor',
      description: 'Fabricamos malla ciclónica a la medida.',
      serviceAreas: ['Tlaxcala', 'Puebla'],
      modules: ['ventas_ia'],
    })
    const otherBiz = await createBusiness(db!, owner.id, {
      name: `${tag} Otro Negocio`,
      nicheKey: 'tienda',
      modules: ['ventas_ia'],
    })

    // Damos 3 créditos al negocio
    await db!.business.update({ where: { id: biz.id }, data: { creditsBalance: 3 } })

    const activeOffering = await createOffering(db!, biz.id, {
      name: 'Rollo Malla 20m',
      type: 'PRODUCT',
      price: 1250,
      description: 'Calibre 10.5 galvanizado',
    })
    const inactiveOffering = await createOffering(db!, biz.id, {
      name: 'Producto Pausado',
      type: 'PRODUCT',
      price: 999,
      isActive: false,
    })
    await createOffering(db!, otherBiz.id, {
      name: 'Producto Ajeno Secreto',
      type: 'PRODUCT',
      price: 500,
    })

    const examples = buildStarterExamples(
      { nicheKey: biz.nicheKey, serviceAreas: biz.serviceAreas },
      [{ name: activeOffering.name, type: activeOffering.type }]
    )
    expect(examples.length).toBeGreaterThanOrEqual(3)
    expect(examples[0]).toContain('Rollo Malla 20m')

    let capturedPrompt = ''
    const mockGenerate = vi.fn().mockImplementation(async (prompt: string) => {
      capturedPrompt = prompt
      return {
        reply: 'El Rollo Malla 20m cuesta 1250 MXN. ¿A qué zona sería tu entrega?',
        handoff: false,
        readyToClose: true,
        summary: 'Quiere 2 rollos de Malla 20m en Tlaxcala.',
      }
    })

    const charge: Charge = {
      businessId: biz.id,
      userId: owner.id,
      cost: SALES_LAB_COST,
      description: SALES_LAB_CHARGE_DESCRIPTION,
    }

    const result = await executeSalesLabTurn(
      db!,
      biz.id,
      {
        message: 'Hola, cuánto cuesta el rollo de malla?',
        history: [{ from: 'cliente', text: 'Buenas tardes' }],
        customerName: 'Rosa',
      },
      {
        charge: async () => {
          const ok = await chargeCredits(db!, charge)
          return ok ? { ok: true } : { ok: false, error: NO_CREDITS_MESSAGE, status: 402 }
        },
        refund: async () => {
          await refundCredits(db!, charge)
        },
        generate: mockGenerate,
      }
    )

    expect(mockGenerate).toHaveBeenCalledTimes(1)
    expect(capturedPrompt).toContain(`${tag} Mallas del Centro`)
    expect(capturedPrompt).toContain('Rollo Malla 20m')
    expect(capturedPrompt).toContain('1250')
    expect(capturedPrompt).toContain('Tlaxcala')
    expect(capturedPrompt).toContain('Rosa')
    expect(capturedPrompt).not.toContain(inactiveOffering.name)
    expect(capturedPrompt).not.toContain('Producto Ajeno Secreto')

    expect(result.reply.readyToClose).toBe(true)
    expect(result.reply.summary).toContain('Tlaxcala')
    expect(result.creditsBalance).toBe(2)

    // Verifica que se registró la transacción de cobro y NO se creó ningún contacto ni mensaje
    const [txs, contactsCount, convCount] = await Promise.all([
      db!.creditTransaction.findMany({ where: { businessId: biz.id } }),
      db!.contact.count({ where: { businessId: biz.id } }),
      db!.conversation.count({ where: { businessId: biz.id } }),
    ])
    expect(txs).toHaveLength(1)
    expect(txs[0].amount).toBe(-1)
    expect(txs[0].type).toBe('AI_GENERATION')
    expect(contactsCount).toBe(0)
    expect(convCount).toBe(0)
  })

  it('bloquea con 402 si no hay créditos y reembolsa automáticamente si la IA falla', async () => {
    const owner = await db!.user.create({
      data: { email: `${tag}-o2@x.com`, supabaseAuthId: `${tag}-o2` },
    })
    const biz = await createBusiness(db!, owner.id, {
      name: `${tag} Sin Saldo`,
      nicheKey: 'consultorio',
      modules: ['ventas_ia'],
    })

    // Saldo inicial en 0
    await db!.business.update({ where: { id: biz.id }, data: { creditsBalance: 0 } })

    const charge: Charge = {
      businessId: biz.id,
      userId: owner.id,
      cost: SALES_LAB_COST,
      description: SALES_LAB_CHARGE_DESCRIPTION,
    }
    const mockGenerate = vi.fn().mockRejectedValue(new Error('Gemini caído'))

    await expect(
      executeSalesLabTurn(
        db!,
        biz.id,
        { message: 'Hola, tienen cita hoy?' },
        {
          charge: async () => {
            const ok = await chargeCredits(db!, charge)
            return ok ? { ok: true } : { ok: false, error: NO_CREDITS_MESSAGE, status: 402 }
          },
          refund: async () => {
            await refundCredits(db!, charge)
          },
          generate: mockGenerate,
        }
      )
    ).rejects.toMatchObject({ code: 'NO_CREDITS', status: 402 })
    expect(mockGenerate).not.toHaveBeenCalled()

    // Ahora damos 2 créditos y hacemos fallar a la IA: debe reembolsar el crédito cobrado
    await db!.business.update({ where: { id: biz.id }, data: { creditsBalance: 2 } })

    await expect(
      executeSalesLabTurn(
        db!,
        biz.id,
        { message: 'Hola, tienen cita hoy?' },
        {
          charge: async () => {
            const ok = await chargeCredits(db!, charge)
            return ok ? { ok: true } : { ok: false, error: NO_CREDITS_MESSAGE, status: 402 }
          },
          refund: async () => {
            await refundCredits(db!, charge)
          },
          generate: mockGenerate,
        }
      )
    ).rejects.toMatchObject({ code: 'AI_ERROR', status: 502 })

    const after = await db!.business.findUniqueOrThrow({
      where: { id: biz.id },
      select: { creditsBalance: true },
    })
    expect(after.creditsBalance).toBe(2)

    const txs = await db!.creditTransaction.findMany({
      where: { businessId: biz.id },
      orderBy: { createdAt: 'asc' },
    })
    expect(txs.map((t) => [t.type, t.amount])).toEqual([
      ['AI_GENERATION', -1],
      ['REFUND', 1],
    ])
  })
})
