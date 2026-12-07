import type { MetadataRoute } from 'next'
import { prisma } from '@/lib/prisma'
import { getPublicSitemapStores } from '@/lib/catalog/public-store'
import { getSiteOrigin } from '@/lib/seo/site-url'

export const dynamic = 'force-dynamic'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = getSiteOrigin()
  const now = new Date()

  const staticEntries: MetadataRoute.Sitemap = [
    {
      url: `${origin}/`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 1,
    },
    {
      url: `${origin}/privacidad`,
      lastModified: now,
      changeFrequency: 'yearly',
      priority: 0.3,
    },
    {
      url: `${origin}/terminos`,
      lastModified: now,
      changeFrequency: 'yearly',
      priority: 0.3,
    },
  ]

  try {
    const stores = await getPublicSitemapStores(prisma)
    const storeEntries: MetadataRoute.Sitemap = stores.map((store) => ({
      url: `${origin}/t/${encodeURIComponent(store.slug)}`,
      lastModified: store.lastModified,
      changeFrequency: 'daily',
      priority: 0.8,
    }))
    return [...staticEntries, ...storeEntries]
  } catch {
    return staticEntries
  }
}
