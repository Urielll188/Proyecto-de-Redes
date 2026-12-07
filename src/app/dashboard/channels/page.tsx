import type { CSSProperties, ReactNode } from 'react'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { CopyButton } from '@/components/dashboard/CopyButton'
import { getBusinessContext } from '@/lib/business/context'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://blitzr.ngssgr.easypanel.host'

function Card({ color, title, status, children }: { color: string; title: string; status: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-[28px] border border-line bg-surface/90 p-[18px] sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 className="font-display text-xl font-extrabold text-foreground">{title}</h2>
        <span className="bz-tint rounded-full px-3 py-1 text-xs font-bold" style={{ '--c': color } as CSSProperties}>
          {status}
        </span>
      </div>
      <div className="mt-3 space-y-3 text-sm text-muted">{children}</div>
    </section>
  )
}

const BUTTON = 'bz-press inline-flex min-h-12 items-center justify-center rounded-full bg-foreground px-6 text-sm font-extrabold text-background'

export default async function ChannelsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const ctx = await getBusinessContext()
  if (!ctx) redirect('/onboarding')
  const params = await searchParams
  const error = typeof params.error === 'string' ? params.error : null
  const success = typeof params.success === 'string' || typeof params.status === 'string'

  const [accounts, offeringsWithPhoto, whatsapp] = await Promise.all([
    prisma.socialAccount.findMany({ where: { userId: ctx.user.id }, select: { provider: true, accountName: true } }),
    prisma.offering.count({ where: { businessId: ctx.business.id, isActive: true, NOT: { imageUrls: { isEmpty: true } } } }),
    prisma.whatsappInstance.findFirst({ where: { businessId: ctx.business.id }, select: { status: true } }),
  ])
  const fb = accounts.find((a) => a.provider === 'FACEBOOK')
  const ig = accounts.find((a) => a.provider === 'INSTAGRAM')
  const tiktok = accounts.find((a) => a.provider === 'TIKTOK')
  const metaReady = Boolean(process.env.META_APP_ID && process.env.META_APP_SECRET)
  const feedUrl = `${APP_URL}/t/${ctx.business.slug}/catalogo.csv`
  const waConnected = whatsapp?.status === 'CONECTADO'

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header>
        <p className="text-sm text-muted">{ctx.business.name}</p>
        <h1 className="font-display text-[clamp(28px,8vw,40px)] font-extrabold leading-tight tracking-[-0.035em] text-foreground">
          Redes sociales
        </h1>
        <p className="mt-1 max-w-xl text-sm text-muted">Dónde vendes y qué está conectado a BLITZR.</p>
      </header>

      {error && (
        <p className="bz-tint rounded-[18px] px-4 py-3 text-sm font-semibold" style={{ '--c': '#ff5fa2' } as CSSProperties}>
          No se pudo conectar la cuenta. Intenta de nuevo; si sigue fallando, avísale a Claude.
        </p>
      )}
      {success && !error && (
        <p className="bz-tint rounded-[18px] px-4 py-3 text-sm font-semibold" style={{ '--c': '#5eead4' } as CSSProperties}>
          Cuenta conectada.
        </p>
      )}

      <Card color={waConnected ? '#5eead4' : '#ffd36b'} title="WhatsApp" status={waConnected ? 'Conectado' : 'Sin conectar'}>
        <p>La vendedora IA contesta a tus clientes y les da seguimiento.</p>
        <Link href="/dashboard/whatsapp" className={BUTTON}>
          {waConnected ? 'Ver mi WhatsApp' : 'Conectar con QR'}
        </Link>
      </Card>

      <Card color={offeringsWithPhoto ? '#5eead4' : '#ffd36b'} title="Catálogo en Facebook e Instagram" status={`${offeringsWithPhoto} productos con foto`}>
        <p>
          Con este enlace tus productos aparecen en la tienda de tu Página de Facebook y de Instagram, y los puedes usar en anuncios. Facebook lo vuelve a
          leer cada día: si cambias un precio aquí, allá se actualiza solo.
        </p>
        <p className="break-all rounded-[16px] border border-line bg-raised px-4 py-3 font-mono text-sm text-foreground">{feedUrl}</p>
        <div className="flex flex-wrap gap-2">
          <CopyButton text={feedUrl} />
          <a
            href="https://business.facebook.com/commerce"
            target="_blank"
            rel="noopener noreferrer"
            className="bz-press inline-flex min-h-11 items-center rounded-full border border-line bg-raised px-4 text-sm font-bold text-foreground"
          >
            Abrir Commerce Manager ↗
          </a>
        </div>
        <details>
          <summary className="cursor-pointer font-bold text-foreground">Cómo ponerlo (una sola vez, 5 minutos)</summary>
          <ol className="mt-2 list-decimal space-y-1.5 pl-5">
            <li>Abre Commerce Manager con tu cuenta de Facebook y elige “Agregar catálogo”, tipo “Comercio electrónico”.</li>
            <li>En “Agregar productos” elige “Lista de datos” y luego “Actualizaciones programadas”.</li>
            <li>Pega el enlace de arriba y elige que se actualice cada día.</li>
            <li>Conecta el catálogo a tu Página de Facebook y a tu Instagram en “Tiendas”.</li>
          </ol>
          <p className="mt-2">Solo entran productos con foto y precio.</p>
        </details>
      </Card>

      <Card
        color={fb ? '#5eead4' : metaReady ? '#ffd36b' : '#b9a4ff'}
        title="Página de Facebook e Instagram"
        status={fb ? 'Conectado' : metaReady ? 'Sin conectar' : 'Falta activar'}
      >
        <p>
          Conectarlos hace que la vendedora IA conteste los mensajes de Messenger, los de Instagram y los comentarios de tus publicaciones, y que puedas publicar
          desde BLITZR.
        </p>
        {fb || ig ? (
          <ul className="space-y-1 text-foreground">
            {fb && <li>Facebook: {fb.accountName}</li>}
            {ig && <li>Instagram: {ig.accountName}</li>}
          </ul>
        ) : null}
        {metaReady ? (
          <a href="/api/auth/meta" className={BUTTON}>
            {fb ? 'Volver a conectar' : 'Conectar Facebook e Instagram'}
          </a>
        ) : (
          <p className="rounded-[16px] border border-dashed border-line bg-raised px-4 py-3">
            Falta crear la app de BLITZR en Meta para desarrolladores. Es gratis; Claude te guía paso a paso y la deja configurada.
          </p>
        )}
      </Card>

      <Card color={tiktok ? '#5eead4' : '#b9a4ff'} title="TikTok" status={tiktok ? 'Conectado' : 'A mano por ahora'}>
        <p>
          Publicar directo desde BLITZR necesita una revisión de TikTok. Mientras, en Crear contenido tienes el guion del video y la imagen para subirlos
          tú.
        </p>
        <Link href="/dashboard/marketing" className={BUTTON}>
          Crear un guion de video
        </Link>
      </Card>
    </div>
  )
}
