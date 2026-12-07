/** Panel de administrador y seguimiento automático. Solo corre con TEST_DATABASE_URL (nunca producción). */
import { PrismaClient } from '@prisma/client'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { isPlatformAdmin } from '@/lib/admin/access'
import { NotEnoughCreditsError, recordPayment, registerClient } from '@/lib/admin/clients'
import { ensureAppUser } from '@/lib/business/provision'
import { runFollowUps } from '@/lib/followups/run'

const url = process.env.TEST_DATABASE_URL
const db = url ? new PrismaClient({ datasources: { db: { url } } }) : null
const HOUR = 3_600_000

it('solo los correos de la lista son administradores', () => {
  expect(isPlatformAdmin('Ana@x.com', 'ana@x.com, leo@x.com')).toBe(true)
  expect(isPlatformAdmin('otra@x.com', 'ana@x.com')).toBe(false)
  expect(isPlatformAdmin('ana@x.com', '')).toBe(false)
  expect(isPlatformAdmin('', 'ana@x.com,')).toBe(false)
})

describe.skipIf(!db)('administrador y seguimiento (integración)', () => {
  const tag = `adm-${Date.now()}`
  let adminId = ''
  beforeAll(async () => {
    adminId = (await ensureAppUser(db!, { id: `${tag}-admin`, email: `${tag}-admin@x.com` })).id
  })
  afterAll(async () => {
    await db!.creditTransaction.deleteMany({ where: { user: { email: { startsWith: tag } } } })
    await db!.business.deleteMany({ where: { members: { some: { user: { email: { startsWith: tag } } } } } })
    await db!.user.deleteMany({ where: { email: { startsWith: tag } } })
    await db!.$disconnect()
  })

  it('registra un negocio y el cliente entra a él solo con su correo verificado', async () => {
    const email = `${tag}-cliente@x.com`
    const business = await registerClient(db!, adminId, { name: 'Tacos Leo', nicheKey: 'restaurante', ownerEmail: email, whatsappNumber: '', monthlyAmount: '', agreement: 'Trueque', nextPaymentAt: '' })
    const client = { id: `${tag}-cli`, email }
    const user = await ensureAppUser(db!, client)
    expect(await db!.businessMember.count({ where: { userId: user.id } })).toBe(0)
    await ensureAppUser(db!, { ...client, email_confirmed_at: new Date().toISOString() })
    expect(await db!.businessMember.findMany({ where: { userId: user.id } })).toMatchObject([{ businessId: business.id, role: 'OWNER' }])
  })

  it('guarda pagos con sus créditos y nunca deja saldo negativo', async () => {
    const { id: businessId } = await registerClient(db!, adminId, { name: 'Pagos', nicheKey: 'general' })
    const pay = (credits: number) => recordPayment(db!, adminId, { businessId, amount: '1500.50', method: 'Efectivo', concept: 'Instalación', credits, nextPaymentAt: '2027-01-04' })
    await pay(100)
    await expect(pay(-101)).rejects.toThrow(NotEnoughCreditsError)
    await pay(-40)
    const b = await db!.business.findUniqueOrThrow({ where: { id: businessId }, include: { payments: true, clientAccount: true } })
    expect(b.creditsBalance).toBe(60)
    expect(b.payments.map((p) => p.amount.toString())).toEqual(['1500.5', '1500.5'])
    expect(b.clientAccount?.nextPaymentAt?.toISOString().slice(0, 10)).toBe('2027-01-04')
  })

  it('da seguimiento una sola vez por etapa y respeta BAJA, horario y apagado', async () => {
    const now = new Date('2026-12-04T18:00:00Z') // mediodía en México
    const { id: businessId } = await registerClient(db!, adminId, { name: 'Seguimiento', nicheKey: 'general' })
    const on = { seguimiento: { enabled: true } }
    await db!.business.update({
      where: { id: businessId },
      data: { creditsBalance: 5, settings: on, whatsappInstance: { create: { instanceName: tag, status: 'CONECTADO' } } },
    })
    const contact = (phone: string, hours: number, extra = {}) =>
      db!.contact.create({
        data: {
          businessId, phone, name: 'Eva Ruiz', lastInboundAt: new Date(now.getTime() - hours * HOUR), lastOutboundAt: new Date(now.getTime() - hours * HOUR + 60_000),
          conversations: { create: { businessId } }, ...extra,
        },
      })
    await contact('1', 25)
    await contact('2', 25, { optedOut: true })
    await contact('3', 10)
    await contact('4', 25, { stage: 'CLIENTE' })
    await contact('5', 25, { lastOutboundAt: new Date(now.getTime() - 30 * HOUR) })
    await contact('6', 400)
    await contact('fb:7', 25) // llegó por Messenger: no tiene WhatsApp
    await contact('8', 25, { tags: ['personal'] })

    const sent: string[] = []
    const send = async (id: string, to: string, text: string) => {
      if (id === businessId) sent.push(`${to}:${text.slice(0, 8)}`)
      return null
    }
    await runFollowUps(db!, send, new Date('2026-12-04T08:00:00Z')) // 2 a. m.
    expect(sent).toEqual([])
    await Promise.all([runFollowUps(db!, send, now), runFollowUps(db!, send, now)])
    expect(sent).toEqual(['1:Hola Eva'])
    await runFollowUps(db!, send, new Date(now.getTime() + HOUR))
    expect(sent).toHaveLength(1)
    await db!.contact.updateMany({ where: { businessId, phone: { not: '1' } }, data: { optedOut: true } })
    await runFollowUps(db!, send, new Date(now.getTime() + 48 * HOUR))
    expect(sent).toHaveLength(2)
    await db!.business.update({ where: { id: businessId }, data: { settings: {} } })
    await contact('7', 25)
    await runFollowUps(db!, send, now)
    expect(sent).toHaveLength(2)
  })
})
