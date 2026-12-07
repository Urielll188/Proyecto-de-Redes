/**
 * Pruebas de integración de Grupos guiados y Marketplace del día.
 * Nunca llama a Gemini real ni publica en Facebook (usa generadores simulados).
 */
import { PrismaClient } from '@prisma/client'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { createBusiness } from '@/lib/business/service'
import { createOffering } from '@/lib/catalog/offerings'
import { chargeCredits, NO_CREDITS_MESSAGE, refundCredits, type Charge } from '@/lib/billing/ai-credits'
import {
  addFacebookGroup,
  evaluateGroupsForToday,
  generateGroupPostWithAi,
  generateMarketplacePostWithAi,
  getGroupsDashboardData,
  GroupsError,
  markGroupAsPublished,
  markMarketplaceAsPublished,
} from '@/lib/groups/groups'

const url = process.env.TEST_DATABASE_URL
const db = url ? new PrismaClient({ datasources: { db: { url } } }) : null

describe.skipIf(!db)('Grupos guiados y Marketplace (integración)', () => {
  const tag = `grp-${Date.now()}`

  afterAll(async () => {
    await db!.creditTransaction.deleteMany({ where: { business: { name: { startsWith: tag } } } })
    await db!.offering.deleteMany({ where: { business: { name: { startsWith: tag } } } })
    await db!.business.deleteMany({ where: { name: { startsWith: tag } } })
    await db!.user.deleteMany({ where: { email: { startsWith: tag } } })
    await db!.$disconnect()
  })

  it('respeta días permitidos, espera de 3 días, prohíbe textos duplicados seguidos, lee sugerencias de cazador y cobra 1 crédito con IA', async () => {
    const owner = await db!.user.create({
      data: { email: `${tag}-owner@x.com`, supabaseAuthId: `${tag}-owner` },
    })
    const biz = await createBusiness(db!, owner.id, {
      name: `${tag} Libros Centro`,
      nicheKey: 'tienda',
      modules: ['marketing'],
    })

    await db!.business.update({
      where: { id: biz.id },
      data: {
        creditsBalance: 5,
        timezone: 'America/Mexico_City',
        settings: {
          cazador: {
            plan: {
              facebookGroups: ['Libros usados Tlaxcala', 'Estudiantes UATx'],
              postIdeas: ['Muestra 3 libros clásicos con entrega en el centro'],
            },
          },
        },
      },
    })

    const book = await createOffering(db!, biz.id, {
      name: 'El Llano en Llamas',
      type: 'PRODUCT',
      price: 175,
      imageUrls: ['https://storage.test/product-images/biz/llano.jpg'],
    })

    // 2026-12-07 es lunes en America/Mexico_City
    const monday = new Date('2026-12-07T18:00:00Z')

    const groupMon = await addFacebookGroup(db!, biz.id, {
      name: 'Lectores Tlaxcala',
      url: 'https://www.facebook.com/groups/lectorestlaxcala',
      allowedDays: ['lun', 'jue'],
      allowsLinks: false,
    })
    const groupTue = await addFacebookGroup(db!, biz.id, {
      name: 'Solo Martes',
      url: 'https://www.facebook.com/groups/solomartes',
      allowedDays: ['mar'],
      allowsLinks: true,
    })

    const initial = await getGroupsDashboardData(db!, biz.id, monday)
    expect(initial.suggestedGroups).toHaveLength(2)
    expect(initial.suggestedGroups[0].searchUrl).toContain('facebook.com/search/groups')
    expect(initial.postIdeas).toContain('Muestra 3 libros clásicos con entrega en el centro')
    expect(initial.schedule.dueToday.map((g) => g.id)).toEqual([groupMon.id])
    expect(initial.schedule.waiting.map((w) => w.group.id)).toEqual([groupTue.id])
    expect(initial.marketplaceDaily?.offeringId).toBe(book.id)

    // Generar texto con IA para grupo que NO acepta enlaces → limpia URLs y cobra 1 crédito
    let capturedPrompt = ''
    let activeCharge: Charge | null = null
    const generated = await generateGroupPostWithAi(
      db!,
      biz.id,
      groupMon.id,
      { offeringId: book.id, storeBaseUrl: 'https://blitzr.app' },
      {
        charge: async (cost) => {
          activeCharge = { businessId: biz.id, userId: owner.id, cost, description: 'Texto grupo' }
          const ok = await chargeCredits(db!, activeCharge)
          return ok ? { ok: true } : { ok: false, error: NO_CREDITS_MESSAGE, status: 402 }
        },
        refund: async () => {
          if (activeCharge) await refundCredits(db!, activeCharge)
        },
        generateGroupText: vi.fn().mockImplementation(async (prompt: string) => {
          capturedPrompt = prompt
          return 'Tengo El Llano en Llamas en $175 MXN https://blitzr.app/t/x escribe por inbox.'
        }),
      }
    )

    expect(capturedPrompt).toContain('Muestra 3 libros clásicos')
    expect(capturedPrompt).toContain('NO acepta enlaces')
    expect(generated.text).not.toContain('https://')
    expect(generated.creditsBalance).toBe(4)

    // Registrar "Ya publiqué"
    await markGroupAsPublished(db!, biz.id, groupMon.id, { text: generated.text, offeringId: book.id }, monday)

    // No puede repetir exactamente el mismo texto dos veces seguidas (ni en otro grupo)
    await expect(
      markGroupAsPublished(db!, biz.id, groupTue.id, { text: generated.text }, monday)
    ).rejects.toMatchObject({ code: 'DUPLICATE_TEXT', status: 409 })

    // 2 días después (miércoles): el grupo de lunes sigue en espera (< 3 días)
    const afterTwoDays = new Date(monday.getTime() + 2 * 24 * 60 * 60 * 1000)
    const reloaded = await getGroupsDashboardData(db!, biz.id, afterTwoDays)
    const evalMon = evaluateGroupsForToday(
      reloaded.groups.map((g) => (g.id === groupMon.id ? { ...g, allowedDays: ['lun', 'mie', 'jue'] } : g)),
      'America/Mexico_City',
      afterTwoDays
    )
    expect(evalMon.dueToday.some((g) => g.id === groupMon.id)).toBe(false)

    // 3 días después (jueves): ya vuelve a tocarle
    const thursday = new Date(monday.getTime() + 3 * 24 * 60 * 60 * 1000)
    const onThursday = await getGroupsDashboardData(db!, biz.id, thursday)
    expect(onThursday.schedule.dueToday.some((g) => g.id === groupMon.id)).toBe(true)

    // Marketplace del día: genera con IA (1 crédito) y registra publicación
    let mpCharge: Charge | null = null
    const mpGen = await generateMarketplacePostWithAi(db!, biz.id, book.id, {
      charge: async (cost) => {
        mpCharge = { businessId: biz.id, userId: owner.id, cost, description: 'Marketplace' }
        const ok = await chargeCredits(db!, mpCharge)
        return ok ? { ok: true } : { ok: false, error: NO_CREDITS_MESSAGE, status: 402 }
      },
      refund: async () => {
        if (mpCharge) await refundCredits(db!, mpCharge)
      },
      generateMarketplace: vi.fn().mockResolvedValue({
        title: 'Libro El Llano en Llamas — Juan Rulfo',
        description: 'Ejemplar en excelente estado, entrega en centro.',
      }),
    })
    expect(mpGen.creditsBalance).toBe(3)
    expect(mpGen.title).toContain('Llano en Llamas')

    await markMarketplaceAsPublished(
      db!,
      biz.id,
      { offeringId: book.id, title: mpGen.title, description: mpGen.description },
      monday
    )
    const afterMp = await getGroupsDashboardData(db!, biz.id, monday)
    expect(afterMp.marketplaceDaily?.alreadyPublishedToday).toBe(true)

    // Grupo inexistente → GroupsError 404
    await expect(
      markGroupAsPublished(db!, biz.id, 'no-existe', { text: 'Texto diferente para prueba' })
    ).rejects.toBeInstanceOf(GroupsError)
  })
})
