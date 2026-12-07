import type { MetadataRoute } from 'next'
import { getSiteOrigin } from '@/lib/seo/site-url'

export default function robots(): MetadataRoute.Robots {
  const origin = getSiteOrigin()

  return {
    rules: {
      userAgent: '*',
      allow: ['/', '/t/', '/privacidad', '/terminos'],
      disallow: ['/dashboard', '/admin', '/api', '/onboarding', '/invite'],
    },
    sitemap: `${origin}/sitemap.xml`,
  }
}
