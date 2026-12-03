/**
 * Convierte los eventos crudos del webhook de Evolution API en eventos normalizados.
 * Funciones puras: sin base de datos ni red.
 */

export type InboundEvent =
  | {
      type: 'message'
      externalId: string
      fromMe: boolean
      /** JID para responder (tal como lo da WhatsApp) */
      jid: string
      /** Solo dígitos; si WhatsApp solo da un @lid, son los dígitos del lid */
      phone: string
      pushName: string | null
      text: string | null
      mediaType: 'image' | 'audio' | 'video' | 'document' | 'sticker' | null
      timestamp: Date
    }
  | { type: 'connection'; state: 'open' | 'connecting' | 'close'; phone: string | null }
  | { type: 'qr'; base64: string | null }
  | { type: 'ignored'; reason: string }

// El payload de Evolution no tiene tipos publicados; se valida campo por campo abajo.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = Record<string, any>

const digits = (s: string) => s.replace(/@.*/, '').replace(/:\d+$/, '').replace(/\D/g, '')

function pickJid(key: Json): string | null {
  const candidates = [key?.remoteJidAlt, key?.senderPn, key?.remoteJid].filter((v): v is string => typeof v === 'string')
  return candidates.find((j) => j.endsWith('@s.whatsapp.net')) ?? candidates.find((j) => j.endsWith('@lid')) ?? null
}

function extractText(message: Json | undefined): { text: string | null; mediaType: Extract<InboundEvent, { type: 'message' }>['mediaType'] } {
  if (!message) return { text: null, mediaType: null }
  if (typeof message.conversation === 'string') return { text: message.conversation, mediaType: null }
  if (message.extendedTextMessage?.text) return { text: message.extendedTextMessage.text, mediaType: null }
  if (message.imageMessage) return { text: message.imageMessage.caption ?? null, mediaType: 'image' }
  if (message.videoMessage) return { text: message.videoMessage.caption ?? null, mediaType: 'video' }
  if (message.documentMessage) return { text: message.documentMessage.caption ?? null, mediaType: 'document' }
  if (message.audioMessage) return { text: null, mediaType: 'audio' }
  if (message.stickerMessage) return { text: null, mediaType: 'sticker' }
  if (message.buttonsResponseMessage?.selectedDisplayText) return { text: message.buttonsResponseMessage.selectedDisplayText, mediaType: null }
  if (message.listResponseMessage?.title) return { text: message.listResponseMessage.title, mediaType: null }
  return { text: null, mediaType: null }
}

export function parseEvolutionEvent(payload: unknown): InboundEvent {
  if (!payload || typeof payload !== 'object') return { type: 'ignored', reason: 'payload vacío' }
  const p = payload as Json
  const event = String(p.event ?? '').toLowerCase().replace(/_/g, '.')
  const data: Json = p.data ?? {}

  if (event === 'connection.update') {
    const state = data.state === 'open' || data.state === 'connecting' ? data.state : 'close'
    const wuid = typeof data.wuid === 'string' ? data.wuid : typeof p.sender === 'string' ? p.sender : null
    return { type: 'connection', state, phone: state === 'open' && wuid ? digits(wuid) || null : null }
  }

  if (event === 'qrcode.updated') {
    return { type: 'qr', base64: data.qrcode?.base64 ?? data.base64 ?? null }
  }

  if (event === 'messages.upsert') {
    const msg: Json = Array.isArray(data) ? data[0] : Array.isArray(data.messages) ? data.messages[0] : data
    const key: Json = msg?.key ?? {}
    const remote: string = key.remoteJid ?? ''
    if (!remote || remote.endsWith('@g.us') || remote === 'status@broadcast' || remote.endsWith('@newsletter') || remote.endsWith('@broadcast')) {
      return { type: 'ignored', reason: 'grupo, estado o difusión' }
    }
    const jid = pickJid(key)
    if (!jid || !key.id) return { type: 'ignored', reason: 'sin remitente o id' }
    const { text, mediaType } = extractText(msg.message)
    if (!text && !mediaType) return { type: 'ignored', reason: 'tipo de mensaje no soportado' }
    const ts = Number(msg.messageTimestamp)
    return {
      type: 'message',
      externalId: String(key.id),
      fromMe: Boolean(key.fromMe),
      jid,
      phone: digits(jid),
      pushName: typeof msg.pushName === 'string' && msg.pushName.trim() ? msg.pushName.trim() : null,
      text: text?.trim() || null,
      mediaType,
      timestamp: Number.isFinite(ts) && ts > 0 ? new Date(ts * 1000) : new Date(),
    }
  }

  return { type: 'ignored', reason: `evento ${event || 'desconocido'}` }
}

const OPT_OUT = /^\s*(baja|alto|stop|cancelar suscripci[oó]n|ya no me escriban|no me escriban|no me interesa,? no me escriban)\s*[.!]*\s*$/i
const HUMAN = /\b(humano|persona real|asesor|agente|hablar con alguien|encargad[oa])\b/i

export function isOptOut(text: string | null): boolean {
  return !!text && OPT_OUT.test(text)
}

export function wantsHuman(text: string | null): boolean {
  return !!text && HUMAN.test(text)
}
