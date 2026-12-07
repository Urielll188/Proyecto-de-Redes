/**
 * Crear contenido: cobra 1 crédito, usa los productos elegidos, guarda el paquete y
 * devuelve el crédito si la IA falla. Nunca llama a Gemini real.
 */
import { PrismaClient } from '@prisma/client'
import { afterAll, describe, expect, it } from 'vitest'
import { createBusiness } from '@/lib/business/service'
import { chargeCredits, NO_CREDITS_MESSAGE, refundCredits, type Charge } from '@/lib/billing/ai-credits'
import { createContentPack } from '@/lib/content/create'
import { readBannerText } from '@/lib/content/pack'

const url = process.env.TEST_DATABASE_URL
const db = url ? new PrismaClient({ datasources: { db: { url } } }) : null

const PACK = {
  title: 'Clásicos de fin de semana',
  post: 'Llegaron clásicos en excelente estado. Cien años de soledad a 120. Mándame mensaje.',
  hashtags: ['LibrosUsados', '#Tlaxcala', 'lectura en voz'],
  status: 'Cien años de soledad, 120 pesos. Aparta el tuyo.',
  groupPost: 'Vendo Cien años de soledad, 120 pesos, entrega en el centro. Mándame mensaje.',
  video: { hook: '¿Ya leíste este clásico?', scenes: [{ shot: 'El libro en tu mano', onScreen: 'Cien años de soledad', voice: '' }], caption: 'Clásico a 120' },
  banner: { headline: 'Un clásico a tu alcance', subline: 'Ejemplar en excelente estado', badge: 'Ejemplar único' },
}

describe.skipIf(!db)('Crear contenido (integración)', () => {
  const tag = `contenido-${Date.now()}`

  afterAll(async () => {
    await db!.contentVault.deleteMany({ where: { business: { name: { startsWith: tag } } } })
    await db!.creditTransaction.deleteMany({ where: { business: { name: { startsWith: tag } } } })
    await db!.offering.deleteMany({ where: { business: { name: { startsWith: tag } } } })
    await db!.business.deleteMany({ where: { name: { startsWith: tag } } })
    await db!.user.deleteMany({ where: { email: { startsWith: tag } } })
    await db!.$disconnect()
  })

  async function setup(credits: number) {
    const owner = await db!.user.create({ data: { email: `${tag}-${credits}-${Math.random()}@x.com`, supabaseAuthId: `${tag}-${Math.random()}` } })
    const biz = await createBusiness(db!, owner.id, { name: `${tag} Libros ${credits}`, nicheKey: 'tienda' })
    await db!.business.update({ where: { id: biz.id }, data: { creditsBalance: credits } })
    const book = await db!.offering.create({
      data: { businessId: biz.id, name: 'Cien años de soledad', price: 120, imageUrls: ['https://ejemplo.mx/cien.jpg'] },
    })
    let charge: Charge | null = null
    const deps = {
      charge: async (cost: number) => {
        charge = { businessId: biz.id, userId: owner.id, cost, description: 'Contenido' }
        return (await chargeCredits(db!, charge)) ? ({ ok: true } as const) : ({ ok: false, error: NO_CREDITS_MESSAGE, status: 402 } as const)
      },
      refund: async () => {
        if (charge) await refundCredits(db!, charge)
      },
    }
    return { owner, biz, book, deps }
  }

  it('cobra 1 crédito, manda a la IA el producto con su precio y guarda el paquete', async () => {
    const { owner, biz, book, deps } = await setup(3)
    let prompt = ''
    const res = await createContentPack(db!, { businessId: biz.id, userId: owner.id }, { offeringIds: [book.id], idea: 'Fin de semana' }, {
      ...deps,
      generate: async (p) => {
        prompt = p
        return JSON.stringify(PACK)
      },
    })
    expect(prompt).toContain('Cien años de soledad: $120')
    expect(prompt).toContain('Fin de semana')
    expect(res.pack.hashtags).toEqual(['#LibrosUsados', '#Tlaxcala', '#lectura'])
    expect(res.imageUrl).toBe('https://ejemplo.mx/cien.jpg')

    const saved = await db!.contentVault.findUniqueOrThrow({ where: { id: res.id } })
    expect(saved.businessId).toBe(biz.id)
    expect(saved.whatsappFicha).toBe(PACK.status)
    expect(readBannerText(saved.visualPrompt)).toMatchObject({ headline: 'Un clásico a tu alcance', offeringIds: [book.id] })
    const after = await db!.business.findUniqueOrThrow({ where: { id: biz.id } })
    expect(after.creditsBalance).toBe(2)
  })

  it('si la IA devuelve algo roto, devuelve el crédito y no guarda nada', async () => {
    const { owner, biz, book, deps } = await setup(2)
    await expect(
      createContentPack(db!, { businessId: biz.id, userId: owner.id }, { offeringIds: [book.id] }, { ...deps, generate: async () => '{"title":' })
    ).rejects.toMatchObject({ code: 'AI_ERROR' })
    const after = await db!.business.findUniqueOrThrow({ where: { id: biz.id } })
    expect(after.creditsBalance).toBe(2)
    expect(await db!.contentVault.count({ where: { businessId: biz.id } })).toBe(0)
  })

  it('no acepta productos de otro negocio ni pedidos vacíos', async () => {
    const a = await setup(2)
    const b = await setup(2)
    await expect(
      createContentPack(db!, { businessId: a.biz.id, userId: a.owner.id }, { offeringIds: [b.book.id] }, { ...a.deps, generate: async () => JSON.stringify(PACK) })
    ).rejects.toMatchObject({ code: 'EMPTY' })
    const after = await db!.business.findUniqueOrThrow({ where: { id: a.biz.id } })
    expect(after.creditsBalance).toBe(2)
  })
})
