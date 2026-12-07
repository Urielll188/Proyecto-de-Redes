import crypto from 'node:crypto'

export function computeMetaSignature(rawBody: string | Buffer, appSecret: string): string {
  const hmac = crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex')
  return `sha256=${hmac}`
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

/**
 * Valida la firma `X-Hub-Signature-256` que Meta envía en cada webhook POST.
 * Falla cerrado si falta el secreto o la cabecera no coincide.
 */
export function verifyMetaSignature(
  rawBody: string | Buffer,
  signatureHeader: string | null | undefined,
  appSecret: string | undefined = process.env.META_APP_SECRET
): boolean {
  if (!appSecret || !signatureHeader) return false
  const trimmed = signatureHeader.trim()
  if (!trimmed.startsWith('sha256=')) return false
  const expected = computeMetaSignature(rawBody, appSecret)
  return safeEqual(trimmed, expected)
}

/**
 * Valida la verificación inicial GET del webhook de Meta (`hub.mode`, `hub.verify_token`, `hub.challenge`).
 */
export function verifyMetaWebhookChallenge(
  params: {
    mode: string | null
    verifyToken: string | null
    challenge: string | null
  },
  expectedToken: string | undefined = process.env.META_WEBHOOK_VERIFY_TOKEN
): { ok: true; challenge: string } | { ok: false; status: 403 | 503; error: string } {
  if (!expectedToken) {
    return {
      ok: false,
      status: 503,
      error: 'Falta configurar META_WEBHOOK_VERIFY_TOKEN en el servidor.',
    }
  }

  if (
    params.mode !== 'subscribe' ||
    !params.verifyToken ||
    !params.challenge ||
    !safeEqual(params.verifyToken, expectedToken)
  ) {
    return {
      ok: false,
      status: 403,
      error: 'Token de verificación de Meta inválido.',
    }
  }

  return { ok: true, challenge: params.challenge }
}
