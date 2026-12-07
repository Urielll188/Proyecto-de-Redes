import { describe, expect, it } from 'vitest'
import { MetaGraphClient, MetaGraphError } from './graph-client'
import { buildMetaContactPhone, parseContactChannel, parseMetaWebhookPayload } from './parse'
import { computeMetaSignature, verifyMetaSignature, verifyMetaWebhookChallenge } from './signature'

describe('Meta webhook: verificación y firma', () => {
  it('verifica el reto GET y rechaza tokens inválidos o no configurados', () => {
    expect(
      verifyMetaWebhookChallenge(
        { mode: 'subscribe', verifyToken: 'mi-token', challenge: '12345' },
        'mi-token'
      )
    ).toEqual({ ok: true, challenge: '12345' })

    expect(
      verifyMetaWebhookChallenge(
        { mode: 'subscribe', verifyToken: 'malo', challenge: '12345' },
        'mi-token'
      )
    ).toMatchObject({ ok: false, status: 403 })

    expect(
      verifyMetaWebhookChallenge(
        { mode: 'subscribe', verifyToken: 'mi-token', challenge: '12345' },
        undefined
      )
    ).toMatchObject({ ok: false, status: 503 })
  })

  it('valida X-Hub-Signature-256 con HMAC-SHA256 y rechaza firmas alteradas', () => {
    const raw = JSON.stringify({ object: 'page', entry: [] })
    const secret = 'secreto-meta-pruebas'
    const sig = computeMetaSignature(raw, secret)

    expect(verifyMetaSignature(raw, sig, secret)).toBe(true)
    expect(verifyMetaSignature(`${raw} `, sig, secret)).toBe(false)
    expect(verifyMetaSignature(raw, 'sha256=0000', secret)).toBe(false)
    expect(verifyMetaSignature(raw, null, secret)).toBe(false)
    expect(verifyMetaSignature(raw, sig, '')).toBe(false)
  })
})

describe('Meta webhook: parseo de eventos', () => {
  it('parsea DMs de Messenger e Instagram y detecta prefijos de canal', () => {
    expect(buildMetaContactPhone('MESSENGER', '9988')).toBe('fb:9988')
    expect(buildMetaContactPhone('INSTAGRAM', '7766')).toBe('ig:7766')
    expect(parseContactChannel('fb:9988')).toEqual({
      channel: 'MESSENGER',
      externalRecipientId: '9988',
    })
    expect(parseContactChannel('ig:7766')).toEqual({
      channel: 'INSTAGRAM',
      externalRecipientId: '7766',
    })
    expect(parseContactChannel('5215512345678')).toEqual({
      channel: 'WHATSAPP',
      externalRecipientId: '5215512345678',
    })

    const fbEvents = parseMetaWebhookPayload({
      object: 'page',
      entry: [
        {
          id: 'PAGE_1',
          messaging: [
            {
              sender: { id: 'PSID_1' },
              recipient: { id: 'PAGE_1' },
              timestamp: 1796518000000,
              message: { mid: 'm_001', text: 'Hola, ¿cuánto cuesta el libro?' },
            },
          ],
        },
      ],
    })
    expect(fbEvents).toHaveLength(1)
    expect(fbEvents[0]).toMatchObject({
      kind: 'dm',
      channel: 'MESSENGER',
      platformId: 'PAGE_1',
      senderId: 'PSID_1',
      externalId: 'm_001',
      fromPage: false,
      text: 'Hola, ¿cuánto cuesta el libro?',
    })

    const igEvents = parseMetaWebhookPayload({
      object: 'instagram',
      entry: [
        {
          id: 'IG_ACC_1',
          messaging: [
            {
              sender: { id: 'IGSID_9' },
              recipient: { id: 'IG_ACC_1' },
              timestamp: 1796518000000,
              message: { mid: 'ig_m_1', text: 'Me interesa info' },
            },
          ],
        },
      ],
    })
    expect(igEvents).toHaveLength(1)
    expect(igEvents[0]).toMatchObject({
      kind: 'dm',
      channel: 'INSTAGRAM',
      platformId: 'IG_ACC_1',
      senderId: 'IGSID_9',
      externalId: 'ig_m_1',
    })
  })

  it('parsea comentarios de Página de Facebook y comentarios de Instagram e ignora ediciones', () => {
    const fbComments = parseMetaWebhookPayload({
      object: 'page',
      entry: [
        {
          id: 'PAGE_1',
          changes: [
            {
              field: 'feed',
              value: {
                item: 'comment',
                verb: 'add',
                comment_id: 'cmt_100',
                from: { id: 'USER_5', name: 'María' },
                message: 'Precio por favor',
                created_time: 1796518000,
              },
            },
            {
              field: 'feed',
              value: {
                item: 'comment',
                verb: 'edited',
                comment_id: 'cmt_100',
                from: { id: 'USER_5', name: 'María' },
                message: 'Editado',
              },
            },
          ],
        },
      ],
    })
    expect(fbComments).toHaveLength(1)
    expect(fbComments[0]).toMatchObject({
      kind: 'comment',
      channel: 'MESSENGER',
      commentId: 'cmt_100',
      senderId: 'USER_5',
      senderName: 'María',
      fromPage: false,
      text: 'Precio por favor',
    })

    const igComments = parseMetaWebhookPayload({
      object: 'instagram',
      entry: [
        {
          id: 'IG_1',
          changes: [
            {
              field: 'comments',
              value: {
                id: 'ig_cmt_7',
                from: { id: 'IG_1', username: 'mi_libreria' },
                text: 'Gracias por comentar',
              },
            },
          ],
        },
      ],
    })
    expect(igComments).toHaveLength(1)
    expect(igComments[0]).toMatchObject({
      kind: 'comment',
      channel: 'INSTAGRAM',
      commentId: 'ig_cmt_7',
      fromPage: true,
    })
  })
})

describe('MetaGraphClient con fetch falso', () => {
  it('envía DM, respuesta pública y private_replies con Bearer token', async () => {
    const calls: Array<{ url: string; body: Record<string, unknown>; auth: string | null }> = []
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      const headers = new Headers(init?.headers)
      calls.push({
        url,
        body: JSON.parse(String(init?.body ?? '{}')),
        auth: headers.get('authorization'),
      })
      return new Response(JSON.stringify({ message_id: 'out_1', id: 'out_1' }), { status: 200 })
    }) as unknown as typeof fetch

    const client = new MetaGraphClient({ fetchImpl })

    const dmId = await client.sendDirectMessage({
      channel: 'MESSENGER',
      platformId: 'PAGE_1',
      accessToken: 'tok_fb',
      recipientId: 'PSID_1',
      text: 'Hola desde pruebas',
    })
    expect(dmId).toBe('out_1')

    await client.replyToCommentPublic({
      channel: 'MESSENGER',
      commentId: 'cmt_1',
      accessToken: 'tok_fb',
      message: '¡Te mandé mensaje! 📩',
    })

    await client.sendPrivateReplyToComment({
      commentId: 'cmt_1',
      accessToken: 'tok_fb',
      message: 'El libro cuesta $180 MXN.',
    })

    expect(calls[0].url).toBe('https://graph.facebook.com/v21.0/PAGE_1/messages')
    expect(calls[0].auth).toBe('Bearer tok_fb')
    expect(calls[1].url).toBe('https://graph.facebook.com/v21.0/cmt_1/comments')
    expect(calls[2].url).toBe('https://graph.facebook.com/v21.0/cmt_1/private_replies')
  })

  it('lanza MetaGraphError si Meta responde error', async () => {
    const fetchImpl = (async () =>
      new Response(JSON.stringify({ error: { message: 'Invalid token', code: 190 } }), {
        status: 400,
      })) as unknown as typeof fetch

    const client = new MetaGraphClient({ fetchImpl })
    await expect(
      client.sendDirectMessage({
        channel: 'INSTAGRAM',
        platformId: 'IG_1',
        accessToken: 'bad',
        recipientId: 'U_1',
        text: 'hola',
      })
    ).rejects.toBeInstanceOf(MetaGraphError)
  })
})
