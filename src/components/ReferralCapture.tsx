'use client'

import { useEffect } from 'react'
import { REFERRAL_COOKIE, REFERRAL_MAX_AGE_SECONDS, sanitizeReferralCode } from '@/lib/referral'

/**
 * Si el visitante llegó a la portada con `?ref=...`, guarda el valor en una cookie
 * de 30 días. Complementa al middleware cuando se navega desde enlaces internos.
 */
export function ReferralCapture() {
  useEffect(() => {
    try {
      const raw = new URLSearchParams(window.location.search).get('ref')
      const ref = sanitizeReferralCode(raw)
      if (!ref) return
      const secure = window.location.protocol === 'https:' ? '; Secure' : ''
      document.cookie = `${REFERRAL_COOKIE}=${encodeURIComponent(ref)}; Max-Age=${REFERRAL_MAX_AGE_SECONDS}; Path=/; SameSite=Lax${secure}`
    } catch {
      // Ignora entornos sin cookies disponibles
    }
  }, [])

  return null
}
