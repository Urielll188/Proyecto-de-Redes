import crypto from 'node:crypto'

/**
 * Valida el token del puente VPS ↔ web en tiempo constante.
 * Si la variable de entorno no está configurada, rechaza siempre (falla cerrado).
 */
export function isValidBridgeToken(token: string | null | undefined, secret = process.env.MARKETING_BRIDGE_SECRET): boolean {
  if (!secret || !token) return false
  const a = crypto.createHash('sha256').update(token).digest()
  const b = crypto.createHash('sha256').update(secret).digest()
  return crypto.timingSafeEqual(a, b)
}
