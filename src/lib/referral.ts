export const REFERRAL_COOKIE = 'blitzr_ref'
export const REFERRAL_MAX_AGE_SECONDS = 60 * 60 * 24 * 30 // 30 días

const SAFE_REF_PATTERN = /^[a-zA-Z0-9_-]{1,120}$/

/**
 * Limpia y valida el parámetro `ref` antes de guardarlo en cookie.
 * Rechaza caracteres fuera de `[a-zA-Z0-9_-]` para evitar inyección en headers/cookies.
 */
export function sanitizeReferralCode(raw: string | null | undefined): string | null {
  if (!raw) return null
  const trimmed = raw.trim()
  if (!trimmed || !SAFE_REF_PATTERN.test(trimmed)) return null
  return trimmed
}

/** Construye el enlace discreto de cada tienda pública hacia la portada de BLITZR. */
export function buildStoreReferralHref(slug: string): string {
  const cleanSlug = slug
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 100)
  return cleanSlug ? `/?ref=tienda-${cleanSlug}` : '/'
}
