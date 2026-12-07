import Link from 'next/link'
import { redirect } from 'next/navigation'
import { SavedContentList, type SavedItem } from '@/components/dashboard/content/SavedContentList'
import { getBusinessContext } from '@/lib/business/context'
import { readBannerText } from '@/lib/content/pack'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

/** Contenido guardado: todo lo que el negocio ha creado, listo para volver a copiar o compartir. */
export default async function HistoryPage() {
  const ctx = await getBusinessContext()
  if (!ctx) redirect('/onboarding')

  const rows = await prisma.contentVault.findMany({
    where: { businessId: ctx.business.id },
    orderBy: { createdAt: 'desc' },
    take: 60,
    select: {
      id: true,
      topic: true,
      createdAt: true,
      instagramCopy: true,
      tiktokScript: true,
      whatsappFicha: true,
      salesAngle: true,
      imageUrl: true,
      bannerUrl: true,
      visualPrompt: true,
    },
  })

  const items: SavedItem[] = rows.map((r) => {
    const isPack = Boolean(readBannerText(r.visualPrompt))
    return {
      id: r.id,
      title: r.topic,
      date: r.createdAt.toISOString(),
      image: isPack ? `/api/contenido/imagen?id=${r.id}&f=feed` : r.bannerUrl || r.imageUrl,
      isPack,
      texts: [
        { label: 'Publicación', text: r.instagramCopy },
        { label: 'Estado de WhatsApp', text: r.whatsappFicha ?? '' },
        { label: 'Para grupos', text: isPack ? (r.salesAngle ?? '') : '' },
        { label: 'Guion de video', text: r.tiktokScript },
      ].filter((t) => t.text.trim()),
    }
  })

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-muted">{ctx.business.name}</p>
          <h1 className="font-display text-[clamp(28px,8vw,40px)] font-extrabold leading-tight tracking-[-0.035em] text-foreground">
            Contenido guardado
          </h1>
          <p className="mt-1 text-sm text-muted">
            {items.length ? `${items.length} publicaciones creadas. Toca una para copiarla otra vez.` : 'Aquí aparece todo lo que crees.'}
          </p>
        </div>
        <Link
          href="/dashboard/marketing"
          className="bz-press inline-flex min-h-11 items-center rounded-full bg-foreground px-5 text-sm font-extrabold text-background"
        >
          Crear contenido
        </Link>
      </header>
      <SavedContentList items={items} />
    </div>
  )
}
