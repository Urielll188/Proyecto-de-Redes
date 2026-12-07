/** Cazador. La parte con base de datos solo corre con TEST_DATABASE_URL (nunca producción). */
import { PrismaClient } from '@prisma/client'
import { afterAll, describe, expect, it } from 'vitest'
import { registerClient } from '@/lib/admin/clients'
import { ensureAppUser } from '@/lib/business/provision'
import { parseDenue } from '@/lib/hunter/denue'
import { allowedToday, runCampaigns } from '@/lib/hunter/run'

const url = process.env.TEST_DATABASE_URL
const db = url ? new PrismaClient({ datasources: { db: { url } } }) : null
const now = new Date('2026-12-04T18:00:00Z')

it('lee el directorio: exige teléfono, filtra municipio sin acentos y quita repetidos', () => {
  const row = (Nombre: string, Telefono: string, Ubicacion = 'TLALPAN, Tlalpan, CIUDAD DE MÉXICO') => ({ Nombre, Telefono, Ubicacion, Calle: 'Sol' })
  const data = [row('A', '55 1234 5678'), row('B', '5512345678'), row('C', ''), row('D', '5587654321', 'Centro, Cuauhtémoc, CDMX')]
  expect(parseDenue(data).map((p) => p.phone)).toEqual(['525512345678', '525587654321'])
  expect(parseDenue(data, 'cuauhtemoc').map((p) => p.name)).toEqual(['D'])
  expect(parseDenue({ error: 'x' })).toEqual([])
})

it('el tope diario sube poco a poco', () => {
  const day = (n: number) => new Date(now.getTime() + n * 86_400_000)
  expect([0, 1, 30].map((n) => allowedToday(20, now, day(n)))).toEqual([5, 8, 20])
})

describe.skipIf(!db)('campañas (integración)', () => {
  const tag = `caz-${Date.now()}`
  afterAll(async () => {
    await db!.business.deleteMany({ where: { members: { some: { user: { email: { startsWith: tag } } } } } })
    await db!.user.deleteMany({ where: { email: { startsWith: tag } } })
    await db!.$disconnect()
  })

  it('escribe una sola vez, descarta sin WhatsApp y conocidos, y respeta borrador, BAJA y tope', async () => {
    const admin = await ensureAppUser(db!, { id: tag, email: `${tag}@x.com` })
    const { id: businessId } = await registerClient(db!, admin.id, { name: 'Caza', nicheKey: 'distribuidor' })
    await db!.business.update({ where: { id: businessId }, data: { creditsBalance: 5, whatsappInstance: { create: { instanceName: tag, status: 'CONECTADO' } } } })
    const campaign = await db!.campaign.create({ data: { businessId, name: 'x', targetNiche: 'x', targetAreas: [], messageTemplate: 'Hola {nombre}, ¿qué tal?' } })
    const add = (phone: string, minute: number, extra = {}) =>
      db!.contact.create({ data: { businessId, phone, companyName: 'La Luna Azul', source: 'CAZADOR', campaignId: campaign.id, createdAt: new Date(now.getTime() + minute * 1000), ...extra } })
    await add('521', 0, { optedOut: true })
    await add('52sin', 1)
    await add('521000000001', 2)
    await add('52repetido', 3)
    for (let i = 0; i < 6; i++) await add(`5255000000${i}`, 10 + i)
    await db!.contact.create({ data: { businessId, phone: '5219', optedOut: true } })

    const sent: string[] = []
    const whatsapp = {
      find: async (_: string, phone: string) => (phone === '52sin' ? null : phone === '52repetido' ? '5219@s.whatsapp.net' : `${phone}@s.whatsapp.net`),
      send: async (id: string, to: string, text: string) => {
        if (id === businessId) sent.push(`${to.split('@')[0]}|${text}`)
        return null
      },
    }
    await runCampaigns(db!, whatsapp, now)
    expect(sent).toHaveLength(0) // borrador
    await db!.campaign.update({ where: { id: campaign.id }, data: { status: 'ACTIVA', riskAcceptedAt: now } })
    await runCampaigns(db!, whatsapp, new Date('2026-12-05T08:00:00Z'))
    expect(sent).toHaveLength(0) // madrugada
    await Promise.all([runCampaigns(db!, whatsapp, now), runCampaigns(db!, whatsapp, now)])
    for (let i = 0; i < 12; i++) await runCampaigns(db!, whatsapp, now)
    expect(sent).toHaveLength(5)
    expect(new Set(sent.map((s) => s.split('|')[0])).size).toBe(5)
    expect(sent[0]).toContain('521000000001|Hola La Luna Azul, ¿qué tal?')
    expect(sent.every((s) => s.includes('responde BAJA'))).toBe(true)
    expect(sent.some((s) => s.startsWith('5219|') || s.startsWith('521|'))).toBe(false)
  })
})
