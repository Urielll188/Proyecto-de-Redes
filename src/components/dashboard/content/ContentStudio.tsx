'use client'

import { useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import Link from 'next/link'
import { Check, Copy, Download, ImageIcon, Loader2, MessageCircle, Search, Share2, Sparkles, UsersRound, Video } from 'lucide-react'
import { toast } from 'sonner'
import type { BannerText, ContentPack, ImageFormat } from '@/lib/content/pack'

interface StudioOffering {
  id: string
  name: string
  price: number
  photo: string | null
}

interface Result {
  id: string
  pack: ContentPack
  banner: BannerText
}

const IDEAS = ['Llegaron novedades', 'Promoción del día', 'Fin de semana', 'Regreso a clases', 'Últimas piezas', 'Regalo perfecto']
const MAX = 4

const money = (value: number, currency: string) =>
  new Intl.NumberFormat('es-MX', { style: 'currency', currency, maximumFractionDigits: value % 1 ? 2 : 0 }).format(value)

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.success('Copiado. Ya lo puedes pegar.')
  } catch {
    toast.error('No se pudo copiar.')
  }
}

function TextCard({
  icon,
  color,
  title,
  hint,
  text,
  children,
}: {
  icon: ReactNode
  color: string
  title: string
  hint: string
  text: string
  children?: ReactNode
}) {
  return (
    <section className="rounded-[28px] border border-line bg-surface/90 p-[18px] sm:p-6">
      <div className="flex items-start gap-3">
        <span className="bz-tint grid size-11 shrink-0 place-items-center rounded-[16px]" style={{ '--c': color } as CSSProperties}>
          {icon}
        </span>
        <div className="min-w-0">
          <h3 className="font-display text-lg font-extrabold text-foreground">{title}</h3>
          <p className="text-sm text-muted">{hint}</p>
        </div>
      </div>
      <p className="mt-4 whitespace-pre-wrap rounded-[20px] border border-line bg-raised p-4 text-[15px] leading-relaxed text-foreground">
        {text}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void copy(text)}
          className="bz-press inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-foreground px-5 text-sm font-extrabold text-background"
        >
          <Copy className="size-4" aria-hidden /> Copiar
        </button>
        {children}
      </div>
    </section>
  )
}

export function ContentStudio({
  businessName,
  currency,
  credits,
  offerings,
}: {
  businessName: string
  currency: string
  credits: number
  offerings: StudioOffering[]
}) {
  const [selected, setSelected] = useState<string[]>([])
  const [query, setQuery] = useState('')
  const [idea, setIdea] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<Result | null>(null)
  const [format, setFormat] = useState<ImageFormat>('feed')
  const [sharing, setSharing] = useState(false)

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q ? offerings.filter((o) => o.name.toLowerCase().includes(q)) : offerings
  }, [offerings, query])

  const toggle = (id: string) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length >= MAX ? s : [...s, id]))

  const create = async () => {
    if (loading) return
    if (!selected.length && !idea.trim()) {
      setError('Elige al menos un producto o escribe de qué quieres publicar.')
      return
    }
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/contenido', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ offeringIds: selected, idea }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.ok) {
        setError(data?.error || 'No se pudo crear tu contenido. Intenta de nuevo.')
        return
      }
      setResult({ id: data.id, pack: data.pack, banner: data.banner })
      setFormat('feed')
      requestAnimationFrame(() => document.getElementById('resultado')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
    } catch {
      setError('Sin conexión. Revisa tu internet e intenta de nuevo.')
    } finally {
      setLoading(false)
    }
  }

  const imageUrl = result ? `/api/contenido/imagen?id=${result.id}&f=${format}` : ''

  /** En el celular abre el menú de compartir (WhatsApp, Facebook, Instagram…) con la imagen y el texto. */
  const shareImage = async () => {
    if (!result) return
    setSharing(true)
    try {
      const blob = await fetch(imageUrl).then((r) => {
        if (!r.ok) throw new Error('imagen')
        return r.blob()
      })
      const file = new File([blob], `${result.pack.title.slice(0, 30) || 'blitzr'}.png`, { type: 'image/png' })
      const text = `${result.pack.post}\n\n${result.pack.hashtags.join(' ')}`
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.clipboard.writeText(text).catch(() => undefined)
        await navigator.share({ files: [file], text })
        toast.success('El texto también quedó copiado, por si la app no lo pega sola.')
      } else {
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = file.name
        a.click()
        URL.revokeObjectURL(a.href)
      }
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') toast.error('No se pudo compartir la imagen. Usa Descargar.')
    } finally {
      setSharing(false)
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-muted">{businessName}</p>
          <h1 className="font-display text-[clamp(28px,8vw,40px)] font-extrabold leading-tight tracking-[-0.035em] text-foreground">
            Crear contenido
          </h1>
          <p className="mt-1 max-w-xl text-sm text-muted">
            Elige qué quieres vender. La IA ya conoce tu negocio y te arma la imagen, la publicación, tu estado de WhatsApp y un guion de video.
          </p>
        </div>
        <Link
          href="/dashboard/history"
          className="bz-press inline-flex min-h-11 items-center rounded-full border border-line bg-raised px-4 text-sm font-bold text-foreground"
        >
          Ver lo que ya creé
        </Link>
      </header>

      {/* 1. Productos */}
      <section className="rounded-[28px] border border-line bg-surface/90 p-[18px] sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-xl font-extrabold text-foreground">1. ¿Qué quieres vender?</h2>
          <span className="text-sm font-semibold text-muted">
            {selected.length ? `${selected.length} de ${MAX} elegidos` : `Hasta ${MAX} productos`}
          </span>
        </div>

        {offerings.length === 0 ? (
          <div className="mt-4 rounded-[20px] border border-dashed border-line bg-raised p-5 text-sm text-muted">
            Aún no tienes productos en tu catálogo.{' '}
            <Link href="/dashboard/catalogo?asistente=1" className="font-bold text-accent">
              Súbelos con una foto
            </Link>{' '}
            y vuelve, o escribe abajo de qué quieres publicar.
          </div>
        ) : (
          <>
            {offerings.length > 8 && (
              <label className="mt-4 flex min-h-12 items-center gap-2 rounded-full border border-line bg-raised px-4">
                <Search className="size-4 text-muted" aria-hidden />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Buscar en tu catálogo"
                  aria-label="Buscar en tu catálogo"
                  className="min-w-0 flex-1 bg-transparent text-base text-foreground placeholder:text-muted focus:outline-none"
                />
              </label>
            )}
            <ul className="mt-4 grid max-h-[460px] grid-cols-2 gap-3 overflow-y-auto pr-1 sm:grid-cols-3 lg:grid-cols-4">
              {visible.map((o) => {
                const on = selected.includes(o.id)
                return (
                  <li key={o.id}>
                    <button
                      type="button"
                      onClick={() => toggle(o.id)}
                      aria-pressed={on}
                      className={`bz-press relative block w-full cursor-pointer overflow-hidden rounded-[22px] border bg-raised text-left transition ${
                        on ? 'border-accent ring-2 ring-accent' : 'border-line'
                      }`}
                    >
                      {o.photo ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={o.photo} alt="" className="aspect-square w-full object-cover" loading="lazy" />
                      ) : (
                        <span className="grid aspect-square w-full place-items-center text-muted">
                          <ImageIcon className="size-7" aria-hidden />
                        </span>
                      )}
                      <span className="block p-3">
                        <span className="line-clamp-2 text-sm font-bold text-foreground">{o.name}</span>
                        <span className="mt-0.5 block text-sm text-muted">{money(o.price, currency)}</span>
                      </span>
                      {on && (
                        <span className="absolute right-2 top-2 grid size-8 place-items-center rounded-full bg-accent text-background">
                          <Check className="size-4" aria-hidden />
                        </span>
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </section>

      {/* 2. Idea */}
      <section className="rounded-[28px] border border-line bg-surface/90 p-[18px] sm:p-6">
        <h2 className="font-display text-xl font-extrabold text-foreground">2. ¿Alguna idea? (opcional)</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {IDEAS.map((i) => (
            <button
              key={i}
              type="button"
              onClick={() => setIdea(idea === i ? '' : i)}
              aria-pressed={idea === i}
              className={`bz-press min-h-11 cursor-pointer rounded-full border px-4 text-sm font-semibold ${
                idea === i ? 'border-accent bg-accent text-background' : 'border-line bg-raised text-foreground'
              }`}
            >
              {i}
            </button>
          ))}
        </div>
        <textarea
          value={idea}
          onChange={(e) => setIdea(e.target.value.slice(0, 400))}
          rows={2}
          placeholder="Ej. 3 libros por 200 pesos este fin de semana"
          aria-label="Tu idea"
          className="mt-3 w-full resize-none rounded-[20px] border border-line bg-raised px-4 py-3 text-base text-foreground placeholder:text-muted focus:border-accent focus:outline-none"
        />
      </section>

      {error && (
        <p className="bz-tint rounded-[18px] px-4 py-3 text-sm font-semibold" style={{ '--c': '#ff5fa2' } as CSSProperties}>
          {error}
        </p>
      )}

      <div>
        <button
          type="button"
          onClick={() => void create()}
          disabled={loading}
          className="bz-press inline-flex min-h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-foreground px-6 text-base font-extrabold text-background disabled:opacity-60"
        >
          {loading ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <Sparkles className="size-5" aria-hidden />}
          {loading ? 'Creando tu contenido… (unos segundos)' : 'Crear mi contenido · 1 crédito'}
        </button>
        <p className="mt-2 text-center text-xs text-muted">Te quedan {credits} créditos.</p>
      </div>

      {/* Resultado */}
      {result && (
        <div id="resultado" className="bz-stagger scroll-mt-6 space-y-5">
          <h2 className="font-display text-2xl font-extrabold text-foreground">{result.pack.title}</h2>

          <section className="rounded-[28px] border border-line bg-surface/90 p-[18px] sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-display text-lg font-extrabold text-foreground">Imagen lista</h3>
              <div className="flex rounded-full border border-line bg-raised p-1" role="group" aria-label="Tamaño de la imagen">
                {(['feed', 'historia'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFormat(f)}
                    aria-pressed={format === f}
                    className={`min-h-10 cursor-pointer rounded-full px-4 text-sm font-bold ${
                      format === f ? 'bg-foreground text-background' : 'text-muted'
                    }`}
                  >
                    {f === 'feed' ? 'Publicación' : 'Estado / historia'}
                  </button>
                ))}
              </div>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={imageUrl}
              src={imageUrl}
              alt={result.banner.headline}
              className={`mx-auto mt-4 w-full rounded-[22px] border border-line bg-raised ${format === 'feed' ? 'max-w-md' : 'max-w-xs'}`}
            />
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void shareImage()}
                disabled={sharing}
                className="bz-press inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-foreground px-5 text-sm font-extrabold text-background disabled:opacity-60"
              >
                {sharing ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Share2 className="size-4" aria-hidden />}
                Compartir
              </button>
              <a
                href={`${imageUrl}&d=1`}
                className="bz-press inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-raised px-5 text-sm font-bold text-foreground"
              >
                <Download className="size-4" aria-hidden /> Descargar
              </a>
            </div>
          </section>

          <TextCard
            icon={<Sparkles className="size-5" aria-hidden />}
            color="#b9a4ff"
            title="Publicación para Facebook e Instagram"
            hint="Pégala junto con la imagen."
            text={`${result.pack.post}\n\n${result.pack.hashtags.join(' ')}`}
          />

          <TextCard
            icon={<MessageCircle className="size-5" aria-hidden />}
            color="#5eead4"
            title="Estado de WhatsApp"
            hint="Sube la imagen de estado y pon este texto."
            text={result.pack.status}
          >
            <a
              href={`https://wa.me/?text=${encodeURIComponent(result.pack.status)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="bz-press inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-raised px-5 text-sm font-bold text-foreground"
            >
              Abrir WhatsApp
            </a>
          </TextCard>

          <TextCard
            icon={<UsersRound className="size-5" aria-hidden />}
            color="#eba463"
            title="Para grupos de compra-venta"
            hint="Directo y con precio, como se publica en los grupos."
            text={result.pack.groupPost}
          >
            <Link
              href="/dashboard/grupos"
              className="bz-press inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-raised px-5 text-sm font-bold text-foreground"
            >
              Ver mis grupos
            </Link>
          </TextCard>

          {result.pack.video.scenes.length > 0 && (
            <TextCard
              icon={<Video className="size-5" aria-hidden />}
              color="#ff9ecf"
              title="Guion de video corto"
              hint="Para TikTok, Reels o estado. Grábalo con tu celular."
              text={[
                `Gancho (primeros 3 segundos): ${result.pack.video.hook}`,
                ...result.pack.video.scenes.map(
                  (s, i) => `${i + 1}. ${s.shot}\n   En pantalla: ${s.onScreen}${s.voice ? `\n   Dices: ${s.voice}` : ''}`
                ),
                `Descripción: ${result.pack.video.caption}`,
              ].join('\n\n')}
            />
          )}

          <button
            type="button"
            onClick={() => {
              setResult(null)
              setSelected([])
              setIdea('')
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
            className="bz-press inline-flex min-h-12 w-full cursor-pointer items-center justify-center rounded-full border border-line bg-raised px-6 text-base font-bold text-foreground"
          >
            Crear otro
          </button>
        </div>
      )}
    </div>
  )
}
