import { describe, expect, it } from 'vitest'
import { isOptOut, parseEvolutionEvent, wantsHuman } from './parse'
import { instanceNameFor, isValidWebhookToken, webhookToken } from './webhook-token'
import { EvolutionClient, EvolutionError } from './evolution'
import { buildSalesPrompt, parseSalesReply } from '@/lib/ai/sales-agent'

const upsert = (over: Record<string, unknown> = {}, message: Record<string, unknown> = { conversation: 'Hola, ¿precio?' }) => ({
  event: 'messages.upsert',
  instance: 'blitzr-x',
  data: { key: { remoteJid: '5215512345678@s.whatsapp.net', fromMe: false, id: 'ABC123', ...over }, pushName: 'Ana', message, messageTimestamp: 1764700000 },
})

describe('parseEvolutionEvent', () => {
  it('lee un mensaje de texto', () => {
    const ev = parseEvolutionEvent(upsert())
    expect(ev).toMatchObject({ type: 'message', externalId: 'ABC123', fromMe: false, phone: '5215512345678', pushName: 'Ana', text: 'Hola, ¿precio?' })
  })
  it('lee el texto de una imagen con pie de foto', () => {
    expect(parseEvolutionEvent(upsert({}, { imageMessage: { caption: 'este modelo' } }))).toMatchObject({ text: 'este modelo', mediaType: 'image' })
  })
  it('prefiere el número real cuando WhatsApp manda un @lid', () => {
    const ev = parseEvolutionEvent(upsert({ remoteJid: '123456789@lid', remoteJidAlt: '5215599990000@s.whatsapp.net' }))
    expect(ev).toMatchObject({ jid: '5215599990000@s.whatsapp.net', phone: '5215599990000' })
  })
  it('ignora grupos, estados y mensajes sin contenido', () => {
    expect(parseEvolutionEvent(upsert({ remoteJid: '1203@g.us' })).type).toBe('ignored')
    expect(parseEvolutionEvent(upsert({ remoteJid: 'status@broadcast' })).type).toBe('ignored')
    expect(parseEvolutionEvent(upsert({}, { reactionMessage: {} })).type).toBe('ignored')
    expect(parseEvolutionEvent(null).type).toBe('ignored')
  })
  it('acepta el formato MESSAGES_UPSERT y conexiones', () => {
    expect(parseEvolutionEvent({ ...upsert(), event: 'MESSAGES_UPSERT' }).type).toBe('message')
    expect(parseEvolutionEvent({ event: 'connection.update', data: { state: 'open', wuid: '5215511112222@s.whatsapp.net' } })).toEqual({ type: 'connection', state: 'open', phone: '5215511112222' })
    expect(parseEvolutionEvent({ event: 'qrcode.updated', data: { qrcode: { base64: 'data:x' } } })).toEqual({ type: 'qr', base64: 'data:x' })
  })
})

describe('palabras clave', () => {
  it('detecta la baja sin confundir frases normales', () => {
    expect(isOptOut('BAJA')).toBe(true)
    expect(isOptOut(' baja. ')).toBe(true)
    expect(isOptOut('No me escriban')).toBe(true)
    expect(isOptOut('¿hay descuento si bajan el precio?')).toBe(false)
    expect(isOptOut('stop motion?')).toBe(false)
  })
  it('detecta cuando piden a una persona', () => {
    expect(wantsHuman('quiero hablar con un asesor')).toBe(true)
    expect(wantsHuman('¿cuánto cuesta?')).toBe(false)
  })
})

describe('token del webhook', () => {
  const key = 'k'.repeat(40)
  it('es estable por negocio y no sirve para otro', () => {
    const t = webhookToken('neg-1', key)
    expect(isValidWebhookToken('neg-1', t, key)).toBe(true)
    expect(isValidWebhookToken('neg-2', t, key)).toBe(false)
    expect(isValidWebhookToken('neg-1', t.slice(1), key)).toBe(false)
  })
  it('el nombre de instancia no lleva datos personales', () => {
    expect(instanceNameFor('3f2a1b4c-0000-4000-8000-123456789abc')).toBe('blitzr-3f2a1b4c000040008000')
  })
})

describe('EvolutionClient', () => {
  it('manda la apikey y el cuerpo correcto', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = []
    const fetchImpl = (async (url: string, init: RequestInit) => {
      calls.push({ url, init })
      return new Response(JSON.stringify({ key: { id: 'OUT1' } }), { status: 201 })
    }) as unknown as typeof fetch
    const evo = new EvolutionClient({ baseUrl: 'https://evo.test', apiKey: 'secret', fetchImpl })
    const r = await evo.sendText('blitzr-x', '5215512345678', 'hola')
    expect(r.key?.id).toBe('OUT1')
    expect(calls[0].url).toBe('https://evo.test/message/sendText/blitzr-x')
    expect((calls[0].init.headers as Record<string, string>).apikey).toBe('secret')
    expect(JSON.parse(String(calls[0].init.body))).toMatchObject({ number: '5215512345678', text: 'hola' })
  })
  it('convierte errores HTTP en EvolutionError', async () => {
    const fetchImpl = (async () => new Response('{"error":"Forbidden"}', { status: 403 })) as unknown as typeof fetch
    const evo = new EvolutionClient({ baseUrl: 'https://evo.test', apiKey: 'x', fetchImpl })
    await expect(evo.connectionState('a')).rejects.toBeInstanceOf(EvolutionError)
  })
})

describe('vendedora IA', () => {
  const business = { name: 'Taller Rayo', nicheKey: 'taller', description: null, tone: null, serviceAreas: ['Puebla'], currency: 'MXN' }
  it('el prompt incluye catálogo, zonas, datos de cierre y la conversación', () => {
    const p = buildSalesPrompt(
      business,
      [{ name: 'Afinación', type: 'SERVICE', description: 'Bujías y filtros', price: '1200', compareAtPrice: null, durationMinutes: 120, hasPhotos: false }],
      [{ from: 'cliente', text: '¿cuánto la afinación?' }],
      'Luis'
    )
    expect(p).toContain('Afinación — 1200 MXN')
    expect(p).toContain('Puebla')
    expect(p).toContain('vehículo o equipo')
    expect(p).toContain('CLIENTE: ¿cuánto la afinación?')
    expect(p).toContain('Nunca inventes')
  })
  it('sin catálogo le prohíbe dar precios', () => {
    expect(buildSalesPrompt(business, [], [], null)).toContain('no des precios')
  })
  it('si la IA devuelve algo roto, pasa a humano', () => {
    expect(parseSalesReply('no es json')).toMatchObject({ handoff: true, reply: '' })
    expect(parseSalesReply('{"reply":"Hola","handoff":false,"readyToClose":false,"summary":""}')).toMatchObject({ reply: 'Hola', handoff: false })
  })
})
