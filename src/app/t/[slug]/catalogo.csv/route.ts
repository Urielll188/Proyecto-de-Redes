import { prisma } from '@/lib/prisma'
import { getPublicStoreBySlug } from '@/lib/catalog/public-store'
import { buildMetaCatalogCsv } from '@/lib/catalog/meta-feed'

export const dynamic = 'force-dynamic'

/** Catálogo público para Meta Commerce Manager: /t/<tienda>/catalogo.csv */
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const store = await getPublicStoreBySlug(prisma, slug)
  if (!store) return new Response('Tienda no encontrada', { status: 404 })
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://blitzr.ngssgr.easypanel.host'
  return new Response(buildMetaCatalogCsv(store, appUrl), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'public, max-age=900' },
  })
}
