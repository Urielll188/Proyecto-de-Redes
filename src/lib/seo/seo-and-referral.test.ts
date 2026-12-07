import { describe, expect, it } from 'vitest'
import robots from '@/app/robots'
import {
  REFERRAL_COOKIE,
  REFERRAL_MAX_AGE_SECONDS,
  buildStoreReferralHref,
  sanitizeReferralCode,
} from '@/lib/referral'
import { DEFAULT_SITE_URL, getSiteOrigin, getSiteUrl } from '@/lib/seo/site-url'

describe('SEO y sello de referencia (Encargo 4)', () => {
  it('resuelve metadataBase desde variable o usa respaldo seguro', () => {
    expect(getSiteUrl(undefined).origin).toBe(DEFAULT_SITE_URL)
    expect(getSiteUrl('').origin).toBe(DEFAULT_SITE_URL)
    expect(getSiteUrl('no-es-url').origin).toBe(DEFAULT_SITE_URL)
    expect(getSiteUrl('javascript:alert(1)').origin).toBe(DEFAULT_SITE_URL)
    expect(getSiteOrigin('https://mi-blitzr.mx/ruta/extra')).toBe('https://mi-blitzr.mx')
  })

  it('robots.ts permite rutas públicas y bloquea rutas privadas', () => {
    const config = robots()
    const rule = Array.isArray(config.rules) ? config.rules[0] : config.rules
    expect(rule.userAgent).toBe('*')
    expect(rule.allow).toEqual(['/', '/t/', '/privacidad', '/terminos'])
    expect(rule.disallow).toEqual(['/dashboard', '/admin', '/api', '/onboarding', '/invite'])
    expect(config.sitemap).toMatch(/\/sitemap\.xml$/)
  })

  it('valida ref para cookie de 30 días y arma el enlace del sello', () => {
    expect(REFERRAL_COOKIE).toBe('blitzr_ref')
    expect(REFERRAL_MAX_AGE_SECONDS).toBe(60 * 60 * 24 * 30)
    expect(sanitizeReferralCode('tienda-libros_mx')).toBe('tienda-libros_mx')
    expect(sanitizeReferralCode('  tienda-abc  ')).toBe('tienda-abc')
    expect(sanitizeReferralCode('')).toBeNull()
    expect(sanitizeReferralCode('tienda-x; Path=/admin')).toBeNull()
    expect(sanitizeReferralCode('a/b')).toBeNull()
    expect(buildStoreReferralHref('Remate-Libros')).toBe('/?ref=tienda-remate-libros')
  })
})
