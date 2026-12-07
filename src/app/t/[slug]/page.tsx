import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { getPublicStoreBySlug } from '@/lib/catalog/public-store'
import { PublicStoreClient, STORE_THEME_BOOT_SCRIPT, STORE_THEME_CSS } from './PublicStoreClient'

export const dynamic = 'force-dynamic'

interface PublicStorePageProps {
  params: Promise<{ slug: string }>
}

export async function generateMetadata({ params }: PublicStorePageProps): Promise<Metadata> {
  const { slug } = await params
  const store = await getPublicStoreBySlug(prisma, slug)

  if (!store) {
    return {
      title: 'Tienda no encontrada',
      robots: { index: false, follow: false },
    }
  }

  const description =
    store.description?.trim() ||
    `Consulta el catálogo de ${store.name} con fotos, precios actualizados y pedido directo por WhatsApp.`
  const firstPhoto = store.ogImages[0]

  return {
    title: store.name,
    description,
    alternates: {
      canonical: `/t/${store.slug}`,
    },
    openGraph: {
      title: `${store.name} · Catálogo`,
      description,
      type: 'website',
      locale: 'es_MX',
      url: `/t/${store.slug}`,
      ...(firstPhoto ? { images: [{ url: firstPhoto, alt: store.name }] } : {}),
    },
    twitter: {
      card: firstPhoto ? 'summary_large_image' : 'summary',
      title: `${store.name} · Catálogo`,
      description,
      ...(firstPhoto ? { images: [firstPhoto] } : {}),
    },
  }
}

export default async function PublicStorePage({ params }: PublicStorePageProps) {
  const { slug } = await params
  const store = await getPublicStoreBySlug(prisma, slug)

  if (!store) {
    notFound()
  }

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: STORE_THEME_CSS }} />
      <script dangerouslySetInnerHTML={{ __html: STORE_THEME_BOOT_SCRIPT }} />
      <PublicStoreClient store={store} />
    </>
  )
}
