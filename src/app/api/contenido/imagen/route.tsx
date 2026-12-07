import { ImageResponse } from 'next/og'
import { prisma } from '@/lib/prisma'
import { BusinessAccessError, requireBusiness } from '@/lib/business/context'
import { IMAGE_SIZES, readBannerText, type ImageFormat } from '@/lib/content/pack'

/**
 * Imagen lista para publicar: foto real del producto, titular, precio y la marca del negocio.
 * Sin IA (no gasta créditos): se dibuja al momento con los datos del paquete guardado.
 * GET /api/contenido/imagen?id=<ContentVault.id>&f=feed|historia
 */

const fontCache = new Map<string, Promise<ArrayBuffer>>()
function font(url: string): Promise<ArrayBuffer> {
  if (!fontCache.has(url)) {
    fontCache.set(
      url,
      fetch(url).then((r) => {
        if (!r.ok) throw new Error(`fuente ${r.status}`)
        return r.arrayBuffer()
      })
    )
  }
  return fontCache.get(url)!
}
const DISPLAY = 'https://cdn.jsdelivr.net/fontsource/fonts/bricolage-grotesque@latest/latin-800-normal.ttf'
const BODY = 'https://cdn.jsdelivr.net/fontsource/fonts/geist-sans@latest/latin-600-normal.ttf'

const money = (value: number, currency: string) =>
  new Intl.NumberFormat('es-MX', { style: 'currency', currency, maximumFractionDigits: value % 1 ? 2 : 0 }).format(value)

export async function GET(request: Request) {
  try {
    const ctx = await requireBusiness()
    const url = new URL(request.url)
    const id = url.searchParams.get('id') ?? ''
    const format: ImageFormat = url.searchParams.get('f') === 'historia' ? 'historia' : 'feed'
    const download = url.searchParams.get('d') === '1'

    const vault = await prisma.contentVault.findFirst({
      where: { id, businessId: ctx.business.id },
      select: { topic: true, visualPrompt: true, imageUrl: true },
    })
    const banner = vault ? readBannerText(vault.visualPrompt) : null
    if (!vault || !banner) return new Response('No encontrado', { status: 404 })

    const offerings = banner.offeringIds.length
      ? await prisma.offering.findMany({
          where: { businessId: ctx.business.id, id: { in: banner.offeringIds } },
          select: { id: true, price: true, imageUrls: true },
        })
      : []
    const photos = banner.offeringIds
      .map((oid) => offerings.find((o) => o.id === oid)?.imageUrls[0])
      .filter((u): u is string => Boolean(u))
      .slice(0, 3)
    if (!photos.length && vault.imageUrl) photos.push(vault.imageUrl)
    const prices = offerings.map((o) => Number(o.price)).filter((p) => p > 0)
    const priceText = prices.length
      ? `${prices.length > 1 && Math.min(...prices) !== Math.max(...prices) ? 'Desde ' : ''}${money(Math.min(...prices), ctx.business.currency)}`
      : ''

    const { width, height } = IMAGE_SIZES[format]
    const story = format === 'historia'
    const [display, body] = await Promise.all([font(DISPLAY), font(BODY)])
    const name = ctx.business.name
    const headlineSize = banner.headline.length > 28 ? 80 : 96

    return new ImageResponse(
      (
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            background: 'linear-gradient(160deg, #1a1411 0%, #0c0b0a 55%, #140f1d 100%)',
            color: '#f6efe6',
            padding: story ? '120px 64px 140px' : '56px 60px',
            fontFamily: 'Body',
          }}
        >
          {/* Marca */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
            {ctx.business.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={ctx.business.logoUrl} width={64} height={64} style={{ borderRadius: 999, objectFit: 'cover' }} alt="" />
            ) : (
              <div
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: 999,
                  background: '#eba463',
                  color: '#0c0b0a',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontFamily: 'Display',
                  fontSize: 34,
                }}
              >
                {name.trim().charAt(0).toUpperCase()}
              </div>
            )}
            <div style={{ fontSize: 34, display: 'flex' }}>{name.slice(0, 32)}</div>
          </div>

          {/* Fotos */}
          <div style={{ display: 'flex', flex: 1, gap: 18, marginTop: 40, marginBottom: 40, minHeight: 0 }}>
            {photos.length ? (
              photos.map((src) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={src}
                  src={src}
                  alt=""
                  style={{ flex: 1, height: '100%', objectFit: 'cover', borderRadius: 44, border: '2px solid rgba(255,255,255,0.12)' }}
                />
              ))
            ) : (
              // Sin foto: el titular es la imagen.
              <div
                style={{
                  flex: 1,
                  borderRadius: 44,
                  background: 'linear-gradient(150deg, #eba463 0%, #d9865a 45%, #b9a4ff 100%)',
                  color: '#0c0b0a',
                  display: 'flex',
                  alignItems: 'flex-end',
                  padding: 56,
                  fontFamily: 'Display',
                  fontSize: banner.headline.length > 28 ? 104 : 128,
                  lineHeight: 0.98,
                  letterSpacing: -3,
                }}
              >
                {banner.headline}
              </div>
            )}
          </div>

          {/* Texto */}
          {banner.badge && (
            <div style={{ display: 'flex', marginBottom: 22 }}>
              <div
                style={{
                  background: '#b9a4ff',
                  color: '#120d1f',
                  borderRadius: 999,
                  padding: '12px 28px',
                  fontSize: 32,
                  display: 'flex',
                }}
              >
                {banner.badge}
              </div>
            </div>
          )}
          {photos.length > 0 && (
            <div style={{ fontFamily: 'Display', fontSize: headlineSize, lineHeight: 1.02, letterSpacing: -2, display: 'flex' }}>
              {banner.headline}
            </div>
          )}
          {banner.subline && (
            <div style={{ fontSize: 38, color: '#cfc4b8', marginTop: 18, lineHeight: 1.25, display: 'flex' }}>{banner.subline}</div>
          )}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 34, gap: 24 }}>
            {priceText ? (
              <div
                style={{
                  background: '#eba463',
                  color: '#0c0b0a',
                  borderRadius: 999,
                  padding: '14px 36px',
                  fontFamily: 'Display',
                  fontSize: 56,
                  display: 'flex',
                }}
              >
                {priceText}
              </div>
            ) : (
              <div style={{ display: 'flex' }} />
            )}
            <div style={{ fontSize: 32, color: '#5eead4', display: 'flex' }}>Escríbenos por mensaje</div>
          </div>
        </div>
      ),
      {
        width,
        height,
        fonts: [
          { name: 'Display', data: display, weight: 800, style: 'normal' },
          { name: 'Body', data: body, weight: 600, style: 'normal' },
        ],
        headers: {
          'Cache-Control': 'private, max-age=3600',
          ...(download
            ? {
                'Content-Disposition': `attachment; filename="${vault.topic.replace(/[^\w\s-]/g, '').trim().slice(0, 40) || 'blitzr'}-${format}.png"`,
              }
            : {}),
        },
      }
    )
  } catch (err) {
    if (err instanceof BusinessAccessError) return new Response(err.message, { status: err.status })
    console.error('[GET /api/contenido/imagen]', err)
    return new Response('No se pudo dibujar la imagen', { status: 500 })
  }
}
