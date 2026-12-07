/**
 * Pruebas de integración de la Bandeja Meta (Messenger, Instagram DM, comentarios y envío humano).
 * Usa fetch falso y generador IA falso: nunca llama a Meta ni a Gemini reales.
 */
import { PrismaClient } from '@prisma/client'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { createBusiness } from '@/lib/business/service'
import { createOffering } from '@/lib/catalog/offerings'
import { sendHumanMessage, listConversations } from '@/lib/conversations/conversations'
import { MetaGraphClient } from '@/lib/meta/graph-client'
import { handleMetaInboundEvent, PUBLIC_COMMENT_ACK } from '@/lib/meta/inbound'
import { parseMetaWebhookPayload } from '@/lib/meta/parse'
import { PERSONAL_TAG } from '@/lib/whatsapp/inbound'

const url = process.env.TEST_DATABASE_URL
const db = url ? new PrismaClient({ datasources: { db: { url } } }) : null

describe.skipIf(!db)('Bandeja Meta (integración)', () => {
  const tag = `meta-${Date.now()}`

  afterAll(async () => {
    await db!.creditTransaction.deleteMany({ where: { business: { name: { startsWith: tag } } } })
    await db!.message.deleteMany({ where: { conversation: { business: { name: { startsWith: tag } } } } })
    await db!.conversation.deleteMany({ where: { business: { name: { startsWith: tag } } } })
    await db!.contact.deleteMany({ where: { business: { name: { startsWith: tag } } } })
    await db!.offering.deleteMany({ where: { business: { name: { startsWith: tag } } } })
    await db!.socialAccount.deleteMany({ where: { business: { name: { startsWith: tag } } } })
    await db!.connectedAccount.deleteMany({ where: { business: { name: { startsWith: tag } } } })
    await db!.business.deleteMany({ where: { name: { startsWith: tag } } })
    await db!.user.deleteMany({ where: { email: { startsWith: tag } } })
    await db!.$disconnect()
  })

  it('procesa Messenger DM, dedupe por mid, ventana 24h, etiqueta personal, comentarios con private_replies y envío humano por Graph API', async () => {
    const owner = await db!.user.create({
      data: { email: `${tag}-owner@x.com`, supabaseAuthId: `${tag}-owner`, name: 'Hugo Librero' },
    })
    const biz = await createBusiness(db!, owner.id, {
      name: `${tag} Librería Meta`,
      nicheKey: 'tienda',
      modules: ['ventas_ia', 'marketing'],
    })
    await db!.business.update({ where: { id: biz.id }, data: { creditsBalance: 10 } })
    await createOffering(db!, biz.id, { name: 'Rayuela', type: 'PRODUCT', price: 190 })

    const pageId = `PAGE_${tag}`
    const igId = `IG_${tag}`
    await db!.socialAccount.create({
      data: {
        userId: owner.id,
        businessId: biz.id,
        provider: 'FACEBOOK',
        platformId: pageId,
        accountName: 'Librería Meta FB',
        accessToken: 'fake_fb_token',
        isActive: true,
      },
    })
    await db!.connectedAccount.create({
      data: {
        userId: owner.id,
        businessId: biz.id,
        provider: 'INSTAGRAM',
        providerId: igId,
        accountName: '@libreria_meta',
        accessToken: 'fake_ig_token',
        pageAccessToken: 'fake_ig_page_token',
        status: 'ACTIVE',
      },
    })

    const graphCalls: Array<{ url: string; body: Record<string, unknown> }> = []
    let counter = 0
    const fakeFetch = (async (reqUrl: string, init?: RequestInit) => {
      counter += 1
      graphCalls.push({ url: reqUrl, body: JSON.parse(String(init?.body ?? '{}')) })
      return new Response(JSON.stringify({ message_id: `meta_out_${counter}`, id: `meta_out_${counter}` }), {
        status: 200,
      })
    }) as unknown as typeof fetch

    const graph = new MetaGraphClient({ fetchImpl: fakeFetch })
    const now = new Date('2026-12-06T12:00:00Z')
    const mockGenerate = vi.fn().mockResolvedValue({
      reply: 'Rayuela está disponible en $190 MXN. ¿Te lo aparto?',
      handoff: false,
      readyToClose: false,
      summary: 'Pregunta por Rayuela',
    })

    // 1) Messenger DM entrante
    const [dmEvent] = parseMetaWebhookPayload({
      object: 'page',
      entry: [
        {
          id: pageId,
          messaging: [
            {
              sender: { id: 'PSID_101' },
              recipient: { id: pageId },
              timestamp: now.getTime() - 60_000,
              message: { mid: 'mid_fb_1', text: 'Hola, ¿tienes Rayuela?' },
            },
          ],
        },
      ],
    })

    const r1 = await handleMetaInboundEvent(
      { db: db!, graph, generate: mockGenerate, now: () => now },
      dmEvent
    )
    expect(r1).toBe('respondido')
    expect(mockGenerate).toHaveBeenCalledTimes(1)
    expect(graphCalls).toHaveLength(1)
    expect(graphCalls[0].url).toContain(`/${pageId}/messages`)

    // Dedupe por mid: mismo evento dos veces no se procesa de nuevo
    const rDup = await handleMetaInboundEvent(
      { db: db!, graph, generate: mockGenerate, now: () => now },
      dmEvent
    )
    expect(rDup).toBe('duplicado')
    expect(mockGenerate).toHaveBeenCalledTimes(1)

    // 2) Comentario de la propia Página → ignorado
    const [ownComment] = parseMetaWebhookPayload({
      object: 'page',
      entry: [
        {
          id: pageId,
          changes: [
            {
              field: 'feed',
              value: {
                item: 'comment',
                verb: 'add',
                comment_id: 'cmt_own',
                from: { id: pageId, name: 'Librería Meta FB' },
                message: 'Disponible hoy',
                created_time: Math.floor(now.getTime() / 1000),
              },
            },
          ],
        },
      ],
    })
    expect(
      await handleMetaInboundEvent({ db: db!, graph, generate: mockGenerate, now: () => now }, ownComment)
    ).toBe('ignorado')

    // 3) Comentario de cliente en Facebook → respuesta pública corta + private_replies (máximo 1 vez)
    const [userComment] = parseMetaWebhookPayload({
      object: 'page',
      entry: [
        {
          id: pageId,
          changes: [
            {
              field: 'feed',
              value: {
                item: 'comment',
                verb: 'add',
                comment_id: 'cmt_real_1',
                from: { id: 'PSID_202', name: 'Elena' },
                message: '¿Precio de Rayuela?',
                created_time: Math.floor(now.getTime() / 1000) - 30,
              },
            },
          ],
        },
      ],
    })
    const callsBeforeComment = graphCalls.length
    const rComment = await handleMetaInboundEvent(
      { db: db!, graph, generate: mockGenerate, now: () => now },
      userComment
    )
    expect(rComment).toBe('respondido')
    expect(graphCalls.slice(callsBeforeComment)).toEqual([
      {
        url: 'https://graph.facebook.com/v21.0/cmt_real_1/comments',
        body: { message: PUBLIC_COMMENT_ACK },
      },
      {
        url: 'https://graph.facebook.com/v21.0/cmt_real_1/private_replies',
        body: { message: 'Rayuela está disponible en $190 MXN. ¿Te lo aparto?' },
      },
    ])
    // Segundo intento del mismo comentario → duplicado, cero llamadas extra
    expect(
      await handleMetaInboundEvent({ db: db!, graph, generate: mockGenerate, now: () => now }, userComment)
    ).toBe('duplicado')

    // 4) Ventana de 24h vencida en Instagram DM → guarda pero NO responde automático
    const [oldIgDm] = parseMetaWebhookPayload({
      object: 'instagram',
      entry: [
        {
          id: igId,
          messaging: [
            {
              sender: { id: 'IGSID_OLD' },
              recipient: { id: igId },
              timestamp: now.getTime() - 25 * 60 * 60 * 1000,
              message: { mid: 'mid_ig_old', text: 'Hola hace 25 horas' },
            },
          ],
        },
      ],
    })
    const callsBeforeOld = graphCalls.length
    expect(
      await handleMetaInboundEvent({ db: db!, graph, generate: mockGenerate, now: () => now }, oldIgDm)
    ).toBe('fuera_de_ventana_24h')
    expect(graphCalls).toHaveLength(callsBeforeOld)

    // 5) Contacto con etiqueta `personal` nunca recibe respuesta IA
    const personalContact = await db!.contact.create({
      data: {
        businessId: biz.id,
        phone: 'ig:IGSID_FAM',
        name: 'Primo',
        tags: [PERSONAL_TAG],
      },
    })
    const [personalDm] = parseMetaWebhookPayload({
      object: 'instagram',
      entry: [
        {
          id: igId,
          messaging: [
            {
              sender: { id: 'IGSID_FAM' },
              recipient: { id: igId },
              timestamp: now.getTime() - 10_000,
              message: { mid: 'mid_ig_fam', text: 'Qué onda primo' },
            },
          ],
        },
      ],
    })
    expect(personalContact.tags).toContain(PERSONAL_TAG)
    expect(
      await handleMetaInboundEvent({ db: db!, graph, generate: mockGenerate, now: () => now }, personalDm)
    ).toBe('guardado_sin_ia')

    // 6) Conversaciones muestra canal y envío humano usa Graph API respetando ventana 24h
    const listed = await listConversations(db!, biz.id)
    expect(listed.metaChannels).toEqual({ messengerConnected: true, instagramConnected: true })
    const fbConv = listed.conversations.find((c) => c.contact.phone === 'fb:PSID_101')
    expect(fbConv?.channel).toBe('MESSENGER')

    const callsBeforeHuman = graphCalls.length
    const humanSent = await sendHumanMessage(
      db!,
      biz.id,
      fbConv!.id,
      { text: 'Hola, te atiende Hugo personalmente.' },
      { graph, now: () => now }
    )
    expect(humanSent.message.author).toBe('HUMANO')
    expect(humanSent.conversation.aiEnabled).toBe(false)
    expect(graphCalls).toHaveLength(callsBeforeHuman + 1)
    expect(graphCalls[callsBeforeHuman].url).toContain(`/${pageId}/messages`)

    // Envío humano en conversación IG fuera de ventana 24h → bloqueado (409 META_WINDOW_EXPIRED)
    const oldIgConv = listed.conversations.find((c) => c.contact.phone === 'ig:IGSID_OLD')
    await expect(
      sendHumanMessage(
        db!,
        biz.id,
        oldIgConv!.id,
        { text: 'Tarde' },
        { graph, now: () => now }
      )
    ).rejects.toMatchObject({ code: 'META_WINDOW_EXPIRED', status: 409 })
  })
})
