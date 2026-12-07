/** Flujo de un mensaje entrante de WhatsApp. Solo corre con TEST_DATABASE_URL (nunca producción). */
import { PrismaClient } from '@prisma/client'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createBusiness } from '@/lib/business/service'
import { AI_REPLY_COST, MESSAGES, handleConnectionEvent, handleInboundMessage, type InboundDeps } from '@/lib/whatsapp/inbound'
import { parseEvolutionEvent } from '@/lib/whatsapp/parse'
import type { SalesReply } from '@/lib/ai/sales-agent'

const url = process.env.TEST_DATABASE_URL
const db = url ? new PrismaClient({ datasources: { db: { url } } }) : null

let seq = 0
const msg = (text: string, phone = '5215512345678', fromMe = false) => {
  const ev = parseEvolutionEvent({
    event: 'messages.upsert',
    data: { key: { remoteJid: `${phone}@s.whatsapp.net`, fromMe, id: `ID-${Date.now()}-${seq++}` }, pushName: 'Ana', message: { conversation: text } },
  })
  if (ev.type !== 'message') throw new Error('evento inválido')
  return ev
}

describe.skipIf(!db)('mensajes entrantes (integración)', () => {
  const tag = `wa-${Date.now()}`
  let businessId = ''
  const sent: Array<{ to: string; text: string }> = []
  let nextReply: SalesReply = { reply: 'Hola Ana, la afinación cuesta $1,200. ¿Qué carro es?', handoff: false, readyToClose: false, summary: '' }
  const prompts: string[] = []

  const deps = (): InboundDeps => ({
    db: db!,
    send: async (to, text) => {
      sent.push({ to, text })
      return `OUT-${sent.length}`
    },
    generate: async (prompt) => {
      prompts.push(prompt)
      return nextReply
    },
  })

  beforeAll(async () => {
    const owner = await db!.user.create({ data: { email: `${tag}@x.com`, supabaseAuthId: tag } })
    const b = await createBusiness(db!, owner.id, { name: `${tag} Taller`, nicheKey: 'taller' })
    businessId = b.id
    await db!.business.update({ where: { id: b.id }, data: { creditsBalance: 2 } })
    await db!.offering.create({ data: { businessId, type: 'SERVICE', name: 'Afinación', price: 1200, durationMinutes: 120 } })
  })
  afterAll(async () => {
    await db!.business.deleteMany({ where: { name: { startsWith: tag } } })
    await db!.user.deleteMany({ where: { email: { startsWith: tag } } })
    await db!.$disconnect()
  })

  it('guarda contacto y conversación, responde con IA usando el catálogo y cobra 1 crédito', async () => {
    const ev = msg('¿Cuánto cuesta la afinación?')
    expect(await handleInboundMessage(deps(), businessId, ev)).toBe('respondido')
    expect(prompts[0]).toContain('Afinación — 1200')
    expect(sent.at(-1)).toEqual({ to: '5215512345678@s.whatsapp.net', text: nextReply.reply })

    const contact = await db!.contact.findUniqueOrThrow({ where: { businessId_phone: { businessId, phone: '5215512345678' } } })
    expect(contact).toMatchObject({ name: 'Ana', source: 'ENTRANTE', stage: 'INTERESADO' })
    const b = await db!.business.findUniqueOrThrow({ where: { id: businessId } })
    expect(b.creditsBalance).toBe(2 - AI_REPLY_COST)
    expect(await db!.creditTransaction.count({ where: { businessId, type: 'AI_GENERATION' } })).toBe(1)

    // Reintento del webhook con el mismo id: no responde dos veces
    expect(await handleInboundMessage(deps(), businessId, ev)).toBe('duplicado')
    // El eco del mensaje que mandó la IA no pausa la IA
    const echo = msg(nextReply.reply, '5215512345678', true)
    expect(await handleInboundMessage(deps(), businessId, echo)).toBe('duplicado')
    const conv = await db!.conversation.findFirstOrThrow({ where: { businessId } })
    expect(conv.aiEnabled).toBe(true)
  })

  it('si el dueño contesta desde el teléfono, la IA se pausa en ese chat', async () => {
    expect(await handleInboundMessage(deps(), businessId, msg('Hola, soy Pedro del taller', '5215512345678', true))).toBe('humano_escribio')
    expect(await handleInboundMessage(deps(), businessId, msg('ok gracias'))).toBe('guardado_sin_ia')
    await db!.conversation.updateMany({ where: { businessId }, data: { aiEnabled: true } })
  })

  it('cuando la IA junta los datos, pasa a humano con resumen y marca NEGOCIANDO', async () => {
    nextReply = { reply: 'Perfecto, te agendo mañana 10am. El equipo te confirma.', handoff: false, readyToClose: true, summary: 'Afinación, Tsuru 2010, mañana 10am' }
    expect(await handleInboundMessage(deps(), businessId, msg('Tsuru 2010, mañana 10am'))).toBe('pasado_a_humano')
    const c = await db!.contact.findFirstOrThrow({ where: { businessId } })
    expect(c.stage).toBe('NEGOCIANDO')
    expect(c.notes).toContain('LISTO PARA CERRAR: Afinación, Tsuru 2010')
    await db!.conversation.updateMany({ where: { businessId }, data: { aiEnabled: true } })
  })

  it('sin créditos no llama a la IA', async () => {
    const before = prompts.length
    expect(await handleInboundMessage(deps(), businessId, msg('¿y el cambio de aceite?'))).toBe('sin_creditos')
    expect(prompts.length).toBe(before)
    expect((await db!.business.findUniqueOrThrow({ where: { id: businessId } })).creditsBalance).toBe(0)
  })

  it('pedir un asesor pasa a humano sin gastar créditos', async () => {
    await db!.business.update({ where: { id: businessId }, data: { creditsBalance: 5 } })
    expect(await handleInboundMessage(deps(), businessId, msg('quiero hablar con un asesor', '5215500001111'))).toBe('pasado_a_humano')
    expect(sent.at(-1)?.text).toBe(MESSAGES.handoff)
    expect((await db!.business.findUniqueOrThrow({ where: { id: businessId } })).creditsBalance).toBe(5)
  })

  it('la vendedora de WhatsApp recibe los datos del producto y la ficha del negocio', async () => {
    await db!.business.update({ where: { id: businessId }, data: { creditsBalance: 5 } })
    await db!.offering.updateMany({ where: { businessId }, data: { details: { facts: ['Incluye cambio de bujías'] } } })
    const promptsBefore = prompts.length
    await handleInboundMessage(deps(), businessId, msg('¿qué incluye?', '5215577770000'))
    expect(prompts.length).toBe(promptsBefore + 1)
    expect(prompts.at(-1)).toContain('Incluye cambio de bujías')
  })

  it('a un contacto con la etiqueta personal la IA nunca le contesta', async () => {
    await db!.business.update({ where: { id: businessId }, data: { creditsBalance: 5 } })
    await db!.contact.create({ data: { businessId, phone: '5215599990000', tags: ['personal'] } })
    const before = sent.length
    expect(await handleInboundMessage(deps(), businessId, msg('hola, ¿cómo estás?', '5215599990000'))).toBe('guardado_sin_ia')
    expect(sent.length).toBe(before)
    expect((await db!.business.findUniqueOrThrow({ where: { id: businessId } })).creditsBalance).toBe(5)
  })

  it('BAJA marca al contacto, cancela seguimientos y confirma una sola vez', async () => {
    const c = await db!.contact.findFirstOrThrow({ where: { businessId, phone: '5215512345678' } })
    await db!.followUp.create({ data: { businessId, contactId: c.id, ruleKey: 'visto_24h', dueAt: new Date(Date.now() + 86_400_000) } })
    expect(await handleInboundMessage(deps(), businessId, msg('BAJA'))).toBe('baja')
    expect(sent.at(-1)?.text).toBe(MESSAGES.optOut)
    const after = await db!.contact.findUniqueOrThrow({ where: { id: c.id } })
    expect(after.optedOut).toBe(true)
    expect(await db!.followUp.count({ where: { contactId: c.id, status: 'PENDIENTE' } })).toBe(0)
    const sentBefore = sent.length
    expect(await handleInboundMessage(deps(), businessId, msg('baja'))).toBe('baja')
    expect(sent.length).toBe(sentBefore)
  })

  it('actualiza el estado de conexión', async () => {
    await db!.whatsappInstance.create({ data: { businessId, instanceName: `${tag}-inst` } })
    await handleConnectionEvent(db!, businessId, { type: 'qr', base64: 'data:qr' })
    expect((await db!.whatsappInstance.findUniqueOrThrow({ where: { businessId } })).status).toBe('ESPERANDO_QR')
    await handleConnectionEvent(db!, businessId, { type: 'connection', state: 'open', phone: '5215511112222' })
    expect(await db!.whatsappInstance.findUniqueOrThrow({ where: { businessId } })).toMatchObject({ status: 'CONECTADO', phone: '5215511112222', lastQr: null })
  })
})
