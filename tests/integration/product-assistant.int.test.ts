/**
 * Pruebas de integración del Asistente de producto y `buildSalesPrompt` con `details`.
 * Nunca llama a Gemini real (usa generadores simulados inyectables).
 */
import { PrismaClient } from '@prisma/client'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { createBusiness } from '@/lib/business/service'
import { chargeCredits, NO_CREDITS_MESSAGE, refundCredits, type Charge } from '@/lib/billing/ai-credits'
import { buildSalesPrompt } from '@/lib/ai/sales-agent'
import {
  analyzeProductPhotos,
  continueProductAssistantChat,
  saveAssistantOfferings,
} from '@/lib/product-assistant/product-assistant'

const url = process.env.TEST_DATABASE_URL
const db = url ? new PrismaClient({ datasources: { db: { url } } }) : null

describe.skipIf(!db)('Asistente de producto con visión (integración)', () => {
  const tag = `pa-${Date.now()}`

  afterAll(async () => {
    await db!.creditTransaction.deleteMany({ where: { business: { name: { startsWith: tag } } } })
    await db!.offering.deleteMany({ where: { business: { name: { startsWith: tag } } } })
    await db!.business.deleteMany({ where: { name: { startsWith: tag } } })
    await db!.user.deleteMany({ where: { email: { startsWith: tag } } })
    await db!.$disconnect()
  })

  it('detecta varios libros en una foto, cobra por foto/chat, exige precio confirmado y nutre buildSalesPrompt', async () => {
    const owner = await db!.user.create({
      data: { email: `${tag}-owner@x.com`, supabaseAuthId: `${tag}-owner`, name: 'Ana Librera' },
    })
    const biz = await createBusiness(db!, owner.id, {
      name: `${tag} Librería Sur`,
      nicheKey: 'tienda',
    })
    await db!.business.update({ where: { id: biz.id }, data: { creditsBalance: 5 } })

    const fakePhoto = {
      imageUrl: 'https://storage.test/product-images/biz/books.jpg',
      base64: 'A'.repeat(64),
      mimeType: 'image/jpeg' as const,
    }

    let analyzeCharge: Charge | null = null
    const analyzed = await analyzeProductPhotos(
      db!,
      biz.id,
      { photos: [fakePhoto], ownerNote: 'Libros usados' },
      {
        charge: async (cost) => {
          analyzeCharge = { businessId: biz.id, userId: owner.id, cost, description: 'Análisis foto' }
          const ok = await chargeCredits(db!, analyzeCharge)
          return ok ? { ok: true } : { ok: false, error: NO_CREDITS_MESSAGE, status: 402 }
        },
        refund: async () => {
          if (analyzeCharge) await refundCredits(db!, analyzeCharge)
        },
        analyzeWithAi: vi.fn().mockResolvedValue({
          items: [
            {
              photoIndex: 0,
              type: 'PRODUCT',
              name: 'Pedro Páramo — Juan Rulfo',
              description: 'Clásico mexicano en edición de bolsillo.',
              suggestedPrice: 150,
              audience: 'Lectores de literatura latinoamericana y estudiantes',
              sellingPoints: ['Edición ligera', 'Muy buen estado'],
              facts: ['Autor: Juan Rulfo', 'Editorial: RM', 'Idioma: Español'],
              faq: [{ q: '¿Tiene subrayados?', a: 'No, páginas limpias.' }],
              condition: 'Usado en buen estado',
              stock: null,
            },
            {
              photoIndex: 0,
              type: 'PRODUCT',
              name: 'El Principito — Antoine de Saint-Exupéry',
              description: 'Edición ilustrada ideal para regalo.',
              suggestedPrice: 120,
              audience: 'Niños, jóvenes y adultos',
              sellingPoints: ['Ilustraciones a color'],
              facts: ['Autor: Antoine de Saint-Exupéry', 'Tapa blanda'],
              faq: [],
              condition: null,
              stock: null,
            },
          ],
          firstQuestion: '¿Cuántas piezas tienes, cómo entregas, qué pagos aceptas y qué precio confirmas?',
          missingFields: ['precio confirmado', 'existencias', 'entrega o envío', 'formas de pago'],
        }),
      }
    )

    expect(analyzed.items).toHaveLength(2)
    // El precio sugerido NUNCA viene confirmado automáticamente
    expect(analyzed.items[0].suggestedPrice).toBe(150)
    expect(analyzed.items[0].priceConfirmed).toBe(false)
    expect(analyzed.items[0].confirmedPrice).toBeNull()
    expect(analyzed.creditsBalance).toBe(4)

    // Chat corto completa datos comunes (una sola vez) y confirma precios
    let chatCharge: Charge | null = null
    const chatted = await continueProductAssistantChat(
      db!,
      biz.id,
      {
        message: '1 pieza de cada uno, usados, entrego en centro o envío por correo, acepto efectivo o transferencia. Pedro Páramo en 160 y El Principito en 130.',
        items: analyzed.items,
        commonInfo: {},
        history: [{ role: 'assistant', text: analyzed.firstQuestion }],
      },
      {
        charge: async (cost) => {
          chatCharge = { businessId: biz.id, userId: owner.id, cost, description: 'Chat asistente' }
          const ok = await chargeCredits(db!, chatCharge)
          return ok ? { ok: true } : { ok: false, error: NO_CREDITS_MESSAGE, status: 402 }
        },
        refund: async () => {
          if (chatCharge) await refundCredits(db!, chatCharge)
        },
        chatWithAi: vi.fn().mockResolvedValue({
          reply: 'Listo, ya tengo todo completo. Revisa las fichas y guarda las que quieras.',
          readyToSave: true,
          missingFields: [],
          commonUpdates: {
            delivery: 'Entrega en centro o envío por correo',
            paymentMethods: 'Efectivo y transferencia',
            defaultCondition: 'Usado en buen estado',
            defaultStock: '1',
          },
          itemUpdates: [
            { tempId: 'draft-1', confirmedPrice: 160 },
            { tempId: 'draft-2', confirmedPrice: 130 },
          ],
        }),
      }
    )

    expect(chatted.readyToSave).toBe(true)
    expect(chatted.creditsBalance).toBe(3)
    expect(chatted.items[0].confirmedPrice).toBe(160)
    expect(chatted.items[0].details.delivery).toBe('Entrega en centro o envío por correo')
    expect(chatted.items[1].details.condition).toBe('Usado en buen estado')

    // Intentar guardar sin confirmar precio debe fallar con Zod
    await expect(
      saveAssistantOfferings(db!, biz.id, {
        items: [
          {
            type: 'PRODUCT',
            name: 'Sin confirmar',
            price: 150,
            // @ts-expect-error probando rechazo en servidor si priceConfirmed es false
            priceConfirmed: false,
            imageUrls: [],
            details: chatted.items[0].details,
          },
        ],
      })
    ).rejects.toThrow()

    // Guardar los 2 artículos confirmados
    const saved = await saveAssistantOfferings(db!, biz.id, {
      items: chatted.items.map((item) => ({
        type: item.type,
        name: item.name,
        description: item.description,
        price: item.confirmedPrice!,
        priceConfirmed: true,
        imageUrls: item.imageUrls,
        details: item.details,
      })),
    })

    expect(saved).toHaveLength(2)
    expect(saved[0].price).toBe(160)
    expect(saved[0].details?.facts).toContain('Autor: Juan Rulfo')
    expect(saved[0].details?.faq[0]?.q).toBe('¿Tiene subrayados?')

    // Verifica que buildSalesPrompt incluye los details y la regla de no inventar + handoff
    const prompt = buildSalesPrompt(
      {
        name: biz.name,
        nicheKey: biz.nicheKey,
        description: biz.description,
        tone: biz.tone,
        serviceAreas: biz.serviceAreas,
        currency: biz.currency,
      },
      saved.map((o) => ({
        name: o.name,
        type: o.type,
        description: o.description,
        price: String(o.price),
        compareAtPrice: null,
        durationMinutes: null,
        hasPhotos: o.imageUrls.length > 0,
        details: o.details,
      })),
      [{ from: 'cliente', text: '¿Tienes Pedro Páramo y tiene subrayados?' }],
      'Carlos'
    )

    expect(prompt).toContain('Autor: Juan Rulfo')
    expect(prompt).toContain('¿Tiene subrayados?')
    expect(prompt).toContain('Usado en buen estado')
    expect(prompt).toContain('Existencias: 1')
    expect(prompt).toContain('Si te preguntan algo que no está en los datos, no lo inventes')
  })

  it('reembolsa créditos automáticamente si el análisis de fotos falla', async () => {
    const owner = await db!.user.create({
      data: { email: `${tag}-o2@x.com`, supabaseAuthId: `${tag}-o2` },
    })
    const biz = await createBusiness(db!, owner.id, { name: `${tag} Reembolso`, nicheKey: 'tienda' })
    await db!.business.update({ where: { id: biz.id }, data: { creditsBalance: 4 } })

    const fakePhoto = {
      imageUrl: 'https://storage.test/product-images/biz/a.jpg',
      base64: 'B'.repeat(64),
      mimeType: 'image/png' as const,
    }

    let activeCharge: Charge | null = null
    await expect(
      analyzeProductPhotos(
        db!,
        biz.id,
        { photos: [fakePhoto, fakePhoto] },
        {
          charge: async (cost) => {
            activeCharge = { businessId: biz.id, userId: owner.id, cost, description: 'Análisis 2 fotos' }
            const ok = await chargeCredits(db!, activeCharge)
            return ok ? { ok: true } : { ok: false, error: NO_CREDITS_MESSAGE, status: 402 }
          },
          refund: async () => {
            if (activeCharge) await refundCredits(db!, activeCharge)
          },
          analyzeWithAi: vi.fn().mockRejectedValue(new Error('Falla temporal')),
        }
      )
    ).rejects.toMatchObject({ code: 'AI_ERROR', status: 502 })

    const after = await db!.business.findUniqueOrThrow({
      where: { id: biz.id },
      select: { creditsBalance: true },
    })
    expect(after.creditsBalance).toBe(4)
  })
})
