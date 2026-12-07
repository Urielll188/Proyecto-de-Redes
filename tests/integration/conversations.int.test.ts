/**
 * Pruebas de integración del módulo de Conversaciones.
 * Nunca envían mensajes reales por WhatsApp (el envío se simula con `deps.send`).
 */
import { PrismaClient } from '@prisma/client'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { createBusiness } from '@/lib/business/service'
import { createContact } from '@/lib/crm/contacts'
import {
  ConversationError,
  getConversationDetail,
  listConversations,
  resolveConversationForContact,
  sendHumanMessage,
  setConversationAiEnabled,
} from '@/lib/conversations/conversations'

const url = process.env.TEST_DATABASE_URL
const db = url ? new PrismaClient({ datasources: { db: { url } } }) : null

describe.skipIf(!db)('módulo de Conversaciones (integración)', () => {
  const tag = `conv-${Date.now()}`

  afterAll(async () => {
    await db!.message.deleteMany({ where: { conversation: { business: { name: { startsWith: tag } } } } })
    await db!.conversation.deleteMany({ where: { business: { name: { startsWith: tag } } } })
    await db!.whatsappInstance.deleteMany({ where: { business: { name: { startsWith: tag } } } })
    await db!.contact.deleteMany({ where: { business: { name: { startsWith: tag } } } })
    await db!.business.deleteMany({ where: { name: { startsWith: tag } } })
    await db!.user.deleteMany({ where: { email: { startsWith: tag } } })
    await db!.$disconnect()
  })

  it('ordena chats por último mensaje, filtra por modo y guarda respuestas humanas con externalId', async () => {
    const owner = await db!.user.create({
      data: { email: `${tag}-owner@x.com`, supabaseAuthId: `${tag}-owner`, name: 'Laura Dueña' },
    })
    const biz = await createBusiness(db!, owner.id, {
      name: `${tag} Florería`,
      nicheKey: 'tienda',
    })

    await db!.whatsappInstance.create({
      data: {
        businessId: biz.id,
        instanceName: `inst-${tag}-1`,
        status: 'CONECTADO',
        phone: '5215511112222',
      },
    })

    const cHuman = await createContact(db!, biz.id, {
      phone: '5215510003001',
      name: 'Carlos Esperando',
    })
    await db!.contact.update({
      where: { id: cHuman.id },
      data: { whatsappJid: '5215510003001@s.whatsapp.net' },
    })
    const cAi = await createContact(db!, biz.id, {
      phone: '5215510003002',
      name: 'Sofía Con IA',
    })

    const convHuman = await db!.conversation.create({
      data: { businessId: biz.id, contactId: cHuman.id, aiEnabled: false },
    })
    const convAi = await db!.conversation.create({
      data: { businessId: biz.id, contactId: cAi.id, aiEnabled: true },
    })

    const t1 = new Date('2026-12-05T10:00:00Z')
    const t2 = new Date('2026-12-05T11:00:00Z')
    await db!.message.create({
      data: {
        conversationId: convAi.id,
        direction: 'ENTRANTE',
        author: 'CONTACTO',
        body: 'Hola, qué ramos tienen',
        createdAt: t1,
      },
    })
    await db!.message.create({
      data: {
        conversationId: convHuman.id,
        direction: 'ENTRANTE',
        author: 'CONTACTO',
        body: 'Quiero hablar con alguien por favor',
        createdAt: t2,
      },
    })

    // Todos ordenados por último mensaje (convHuman primero porque t2 > t1)
    const allRes = await listConversations(db!, biz.id, { filter: 'all' })
    expect(allRes.whatsapp.connected).toBe(true)
    expect(allRes.counts).toEqual({ all: 2, needsHuman: 1, ai: 1 })
    expect(allRes.conversations.map((c) => c.id)).toEqual([convHuman.id, convAi.id])
    expect(allRes.conversations[0].needsHuman).toBe(true)

    // Filtro: necesitan a una persona
    const needsHumanRes = await listConversations(db!, biz.id, { filter: 'needs_human' })
    expect(needsHumanRes.conversations.map((c) => c.id)).toEqual([convHuman.id])

    // Filtro: atiende la IA
    const aiRes = await listConversations(db!, biz.id, { filter: 'ai' })
    expect(aiRes.conversations.map((c) => c.id)).toEqual([convAi.id])

    // Responder como persona en convAi: llama send simulado, guarda HUMANO + externalId,
    // actualiza lastOutboundAt y pausa la IA (aiEnabled=false)
    const mockSend = vi.fn().mockResolvedValue('wamid.human.001')
    const sent = await sendHumanMessage(
      db!,
      biz.id,
      convAi.id,
      { text: 'Hola Sofía, te atiendo personalmente.' },
      { send: mockSend }
    )

    expect(mockSend).toHaveBeenCalledTimes(1)
    expect(mockSend).toHaveBeenCalledWith('5215510003002', 'Hola Sofía, te atiendo personalmente.')
    expect(sent.message.author).toBe('HUMANO')
    expect(sent.message.direction).toBe('SALIENTE')
    expect(sent.message.externalId).toBe('wamid.human.001')
    expect(sent.conversation.aiEnabled).toBe(false)
    expect(sent.conversation.contact.lastOutboundAt).not.toBeNull()

    // Devolver el chat a la IA
    const handedBack = await setConversationAiEnabled(db!, biz.id, convAi.id, { aiEnabled: true })
    expect(handedBack.aiEnabled).toBe(true)

    // Detalle devuelve historial en orden cronológico
    const detail = await getConversationDetail(db!, biz.id, convAi.id)
    expect(detail?.messages).toHaveLength(2)
    expect(detail?.messages[0].author).toBe('CONTACTO')
    expect(detail?.messages[1].author).toBe('HUMANO')
  })

  it('bloquea envíos a contactos con BAJA, cuando WhatsApp está desconectado y aísla entre negocios', async () => {
    const owner = await db!.user.create({
      data: { email: `${tag}-o2@x.com`, supabaseAuthId: `${tag}-o2` },
    })
    const bizA = await createBusiness(db!, owner.id, { name: `${tag} Negocio A`, nicheKey: 'tienda' })
    const bizB = await createBusiness(db!, owner.id, { name: `${tag} Negocio B`, nicheKey: 'tienda' })

    const contactA = await createContact(db!, bizA.id, { phone: '5215510003010', name: 'Luis Activo' })
    const optedOutContact = await createContact(db!, bizA.id, {
      phone: '5215510003011',
      name: 'Marta Baja',
    })
    await db!.contact.update({
      where: { id: optedOutContact.id },
      data: { optedOut: true, optedOutAt: new Date() },
    })

    const convActive = await db!.conversation.create({
      data: { businessId: bizA.id, contactId: contactA.id, aiEnabled: true },
    })
    const convOptedOut = await db!.conversation.create({
      data: { businessId: bizA.id, contactId: optedOutContact.id, aiEnabled: false },
    })

    const mockSend = vi.fn().mockResolvedValue('wamid.should.not.send')

    // 1) Sin WhatsApp conectado → 409 WHATSAPP_DISCONNECTED, nunca llama send
    await expect(
      sendHumanMessage(db!, bizA.id, convActive.id, { text: 'Hola' }, { send: mockSend })
    ).rejects.toMatchObject({ code: 'WHATSAPP_DISCONNECTED', status: 409 })
    expect(mockSend).not.toHaveBeenCalled()

    // Conectamos WhatsApp en bizA
    await db!.whatsappInstance.create({
      data: { businessId: bizA.id, instanceName: `inst-${tag}-a`, status: 'CONECTADO' },
    })

    // 2) Contacto con optedOut=true → 403 OPTED_OUT, nunca llama send
    await expect(
      sendHumanMessage(db!, bizA.id, convOptedOut.id, { text: '¿Sigues ahí?' }, { send: mockSend })
    ).rejects.toMatchObject({ code: 'OPTED_OUT', status: 403 })
    expect(mockSend).not.toHaveBeenCalled()

    // 3) Aislamiento entre negocios: bizB no puede ver, enviar ni cambiar IA en chats de bizA
    expect(await getConversationDetail(db!, bizB.id, convActive.id)).toBeNull()
    expect(await resolveConversationForContact(db!, bizB.id, contactA.id, { createIfMissing: true })).toBeNull()
    await expect(
      setConversationAiEnabled(db!, bizB.id, convActive.id, { aiEnabled: false })
    ).rejects.toBeInstanceOf(ConversationError)
    await expect(
      sendHumanMessage(db!, bizB.id, convActive.id, { text: 'Intento ajeno' }, { send: mockSend })
    ).rejects.toMatchObject({ code: 'NOT_FOUND', status: 404 })
    expect(mockSend).not.toHaveBeenCalled()
  })
})
