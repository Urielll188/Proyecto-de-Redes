import crypto from 'node:crypto'

/**
 * Cada negocio recibe su webhook en /api/whatsapp/webhook/{businessId}/{token}.
 * El token es un HMAC del businessId: no se guarda en la base y no se puede adivinar
 * sin WHATSAPP_WEBHOOK_SECRET.
 */
function secret(): string {
  const s = process.env.WHATSAPP_WEBHOOK_SECRET
  if (!s || s.length < 32) {
    throw new Error('CONFIG ERROR: WHATSAPP_WEBHOOK_SECRET falta o tiene menos de 32 caracteres')
  }
  return s
}

export function webhookToken(businessId: string, key = secret()): string {
  return crypto.createHmac('sha256', key).update(`wa-webhook:${businessId}`).digest('base64url')
}

export function isValidWebhookToken(businessId: string, token: string, key = secret()): boolean {
  const expected = Buffer.from(webhookToken(businessId, key))
  const given = Buffer.from(token)
  return expected.length === given.length && crypto.timingSafeEqual(expected, given)
}

export function webhookUrlFor(businessId: string): string {
  const base = (process.env.WHATSAPP_WEBHOOK_BASE_URL || process.env.NEXT_PUBLIC_APP_URL || '').replace(/\/+$/, '')
  if (!base.startsWith('https://') && !base.startsWith('http://')) {
    throw new Error('CONFIG ERROR: NEXT_PUBLIC_APP_URL (o WHATSAPP_WEBHOOK_BASE_URL) debe ser la URL pública de la app')
  }
  return `${base}/api/whatsapp/webhook/${businessId}/${webhookToken(businessId)}`
}

/** Nombre de la instancia en Evolution: estable y sin datos personales. */
export function instanceNameFor(businessId: string): string {
  return `blitzr-${businessId.replace(/-/g, '').slice(0, 20)}`
}
