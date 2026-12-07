'use client'

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  MessageCircle,
  Moon,
  Package,
  Search,
  Sun,
  X,
} from 'lucide-react'
import type { PublicStoreData, PublicStoreOffering } from '@/lib/catalog/public-store'
import { buildStoreReferralHref } from '@/lib/referral'

export const STORE_THEME_KEY = 'bz-store-theme'

/**
 * Aplica la preferencia guardada de la tienda antes de pintar, sin interferir
 * con el tema del panel (`bz-theme` / `data-theme`). Si no hay preferencia
 * guardada, el CSS sigue automáticamente `prefers-color-scheme`.
 */
export const STORE_THEME_BOOT_SCRIPT = `try{var t=localStorage.getItem('${STORE_THEME_KEY}');if(t==='light'||t==='dark'){document.documentElement.dataset.storeTheme=t}}catch(e){}`

export const STORE_THEME_CSS = `
[data-store-root]{
  --st-bg:#080707;
  --st-surface:#14110f;
  --st-raised:#1d1916;
  --st-line:#2a2522;
  --st-ink:#f6efe8;
  --st-muted:#b3a89d;
  --st-accent:#eba463;
  --st-accent-bg:rgba(235,164,99,0.16);
  --st-glass:rgba(20,17,15,0.86);
  --st-img-bg:#0f0d0c;
  --st-backdrop:rgba(0,0,0,0.72);
  --st-shadow:0 24px 60px -28px rgba(0,0,0,0.75);
  color-scheme:dark;
}
html[data-store-theme="light"] [data-store-root]{
  --st-bg:#f5f3ee;
  --st-surface:#ffffff;
  --st-raised:#efece6;
  --st-line:#e2ddd5;
  --st-ink:#1a1613;
  --st-muted:#6b625a;
  --st-accent:#b0591a;
  --st-accent-bg:rgba(176,89,26,0.12);
  --st-glass:rgba(255,255,255,0.9);
  --st-img-bg:#eae5dd;
  --st-backdrop:rgba(26,22,19,0.52);
  --st-shadow:0 20px 50px -26px rgba(26,22,19,0.22);
  color-scheme:light;
}
@media (prefers-color-scheme: light){
  html:not([data-store-theme="dark"]) [data-store-root]{
    --st-bg:#f5f3ee;
    --st-surface:#ffffff;
    --st-raised:#efece6;
    --st-line:#e2ddd5;
    --st-ink:#1a1613;
    --st-muted:#6b625a;
    --st-accent:#b0591a;
    --st-accent-bg:rgba(176,89,26,0.12);
    --st-glass:rgba(255,255,255,0.9);
    --st-img-bg:#eae5dd;
    --st-backdrop:rgba(26,22,19,0.52);
    --st-shadow:0 20px 50px -26px rgba(26,22,19,0.22);
    color-scheme:light;
  }
}
`

type StoreTheme = 'light' | 'dark'

const themeListeners = new Set<() => void>()

function subscribeStoreTheme(callback: () => void) {
  themeListeners.add(callback)
  const mq = typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: light)') : null
  const onMediaChange = () => callback()
  mq?.addEventListener('change', onMediaChange)
  return () => {
    themeListeners.delete(callback)
    mq?.removeEventListener('change', onMediaChange)
  }
}

function readStoreTheme(): StoreTheme {
  if (typeof document === 'undefined') return 'dark'
  const attr = document.documentElement.dataset.storeTheme
  if (attr === 'light' || attr === 'dark') return attr
  if (typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: light)').matches) {
    return 'light'
  }
  return 'dark'
}

function applyStoreTheme(next: StoreTheme) {
  document.documentElement.dataset.storeTheme = next
  try {
    localStorage.setItem(STORE_THEME_KEY, next)
  } catch {
    // Sin almacenamiento disponible
  }
  themeListeners.forEach((cb) => cb())
}

interface PublicStoreClientProps {
  store: PublicStoreData
}

function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(amount)
  } catch {
    return `$${amount.toFixed(2)} ${currency}`
  }
}

export function PublicStoreClient({ store }: PublicStoreClientProps) {
  const [search, setSearch] = useState('')
  const [selectedItem, setSelectedItem] = useState<PublicStoreOffering | null>(null)
  const [modalPhotoIdx, setModalPhotoIdx] = useState(0)
  const theme = useSyncExternalStore(subscribeStoreTheme, readStoreTheme, () => 'dark' as StoreTheme)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return store.offerings
    return store.offerings.filter((item) => {
      return (
        item.name.toLowerCase().includes(q) ||
        (item.description ?? '').toLowerCase().includes(q) ||
        (item.condition ?? '').toLowerCase().includes(q) ||
        item.facts.some((f) => f.toLowerCase().includes(q)) ||
        item.sellingPoints.some((s) => s.toLowerCase().includes(q))
      )
    })
  }, [store.offerings, search])

  const openProduct = (item: PublicStoreOffering) => {
    setSelectedItem(item)
    setModalPhotoIdx(0)
  }

  const closeProduct = () => {
    setSelectedItem(null)
    setModalPhotoIdx(0)
  }

  useEffect(() => {
    if (!selectedItem) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeProduct()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [selectedItem])

  const toggleTheme = () => {
    applyStoreTheme(theme === 'dark' ? 'light' : 'dark')
  }

  const refHref = buildStoreReferralHref(store.slug)
  const ThemeIcon = theme === 'dark' ? Sun : Moon
  const themeLabel = theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'

  return (
    <div
      data-store-root=""
      className="flex min-h-dvh flex-col overflow-x-clip bg-[var(--st-bg)] text-[var(--st-ink)] transition-colors duration-200"
    >
      {/* Encabezado de la tienda */}
      <header className="border-b border-[var(--st-line)] bg-[var(--st-surface)]">
        <div className="mx-auto max-w-5xl px-4 pb-6 pt-5 sm:px-6 sm:py-8">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--st-accent)]">
                Catálogo en línea
              </p>
              <h1 className="mt-1 line-clamp-2 break-words font-display text-[clamp(28px,8vw,42px)] font-extrabold leading-[1.04] tracking-[-0.035em] text-[var(--st-ink)]">
                {store.name}
              </h1>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={themeLabel}
              title={themeLabel}
              className="bz-press inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--st-line)] bg-[var(--st-raised)] text-[var(--st-ink)] transition-colors hover:border-[var(--st-accent)]"
            >
              <ThemeIcon className="size-5" aria-hidden />
            </button>
          </div>

          {store.description && (
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--st-muted)] sm:text-base">
              {store.description}
            </p>
          )}

          {store.serviceAreas.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {store.serviceAreas.map((area) => (
                <span
                  key={area}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--st-line)] bg-[var(--st-raised)] px-3 py-1 text-xs font-medium text-[var(--st-ink)]"
                >
                  <MapPin className="size-3.5 shrink-0 text-[var(--st-accent)]" aria-hidden />
                  {area}
                </span>
              ))}
            </div>
          )}
        </div>
      </header>

      {/* Buscador pegado arriba */}
      <div className="sticky top-0 z-30 border-b border-[var(--st-line)] bg-[var(--st-glass)] backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl flex-col gap-2.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-[var(--st-muted)]"
              aria-hidden
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar producto, título, autor o detalle..."
              aria-label="Buscar en la tienda"
              className="min-h-12 w-full rounded-full border border-[var(--st-line)] bg-[var(--st-surface)] pl-11 pr-11 text-sm text-[var(--st-ink)] placeholder:text-[var(--st-muted)] transition-colors focus:border-[var(--st-accent)] focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Limpiar búsqueda"
                className="absolute right-1.5 top-1/2 inline-flex size-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-[var(--st-muted)] hover:text-[var(--st-ink)]"
              >
                <X className="size-4" aria-hidden />
              </button>
            )}
          </div>
          <p className="shrink-0 text-xs font-semibold text-[var(--st-muted)]">
            {filtered.length} {filtered.length === 1 ? 'disponible' : 'disponibles'}
          </p>
        </div>
      </div>

      {/* Catálogo */}
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {store.offerings.length === 0 ? (
          <div className="rounded-[28px] border border-[var(--st-line)] bg-[var(--st-surface)] px-6 py-12 text-center">
            <div className="mx-auto grid size-14 place-items-center rounded-full bg-[var(--st-raised)] text-[var(--st-accent)]">
              <Package className="size-7" aria-hidden />
            </div>
            <h2 className="mt-4 font-display text-xl font-extrabold text-[var(--st-ink)]">
              Catálogo en preparación
            </h2>
            <p className="mx-auto mt-2 max-w-sm text-sm text-[var(--st-muted)]">
              {store.name} todavía no ha publicado artículos en su tienda.
            </p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-[28px] border border-[var(--st-line)] bg-[var(--st-surface)] px-6 py-12 text-center">
            <h2 className="font-display text-xl font-extrabold text-[var(--st-ink)]">
              Sin coincidencias
            </h2>
            <p className="mx-auto mt-2 max-w-sm text-sm text-[var(--st-muted)]">
              No encontramos artículos con esa búsqueda. Intenta con otra palabra.
            </p>
            <button
              type="button"
              onClick={() => setSearch('')}
              className="bz-press mt-5 inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full border border-[var(--st-line)] bg-[var(--st-raised)] px-5 text-sm font-bold text-[var(--st-ink)]"
            >
              Ver todo el catálogo
            </button>
          </div>
        ) : (
          <div className="bz-stagger grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((item) => {
              const firstPhoto = item.imageUrls[0] ?? null
              return (
                <article
                  key={item.id}
                  style={{ boxShadow: 'var(--st-shadow)' }}
                  className="group flex flex-col overflow-hidden rounded-[28px] border border-[var(--st-line)] bg-[var(--st-surface)] transition-colors hover:border-[var(--st-accent)]/60"
                >
                  {/* Zona clicable para abrir detalle del producto */}
                  <button
                    type="button"
                    onClick={() => openProduct(item)}
                    className="flex flex-1 cursor-pointer flex-col text-left focus-visible:outline-none"
                  >
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-[var(--st-img-bg)]">
                      {firstPhoto ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={firstPhoto}
                          alt={item.name}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center">
                          <Package className="size-10 text-[var(--st-muted)] opacity-50" aria-hidden />
                        </div>
                      )}
                      {item.imageUrls.length > 1 && (
                        <span className="absolute bottom-3 right-3 rounded-full bg-black/70 px-2.5 py-1 text-xs font-bold text-white backdrop-blur-sm">
                          1 / {item.imageUrls.length} fotos
                        </span>
                      )}
                    </div>

                    <div className="flex flex-1 flex-col gap-2.5 p-5">
                      {(item.condition || item.stock || item.durationMinutes) && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {item.condition && (
                            <span className="rounded-full border border-[var(--st-line)] bg-[var(--st-raised)] px-2.5 py-0.5 text-xs font-semibold text-[var(--st-ink)]">
                              {item.condition}
                            </span>
                          )}
                          {item.stock && (
                            <span className="rounded-full bg-[var(--st-accent-bg)] px-2.5 py-0.5 text-xs font-bold text-[var(--st-accent)]">
                              Disponibles: {item.stock}
                            </span>
                          )}
                          {item.durationMinutes && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--st-line)] bg-[var(--st-raised)] px-2.5 py-0.5 text-xs font-medium text-[var(--st-muted)]">
                              <Clock className="size-3" aria-hidden />
                              {item.durationMinutes} min
                            </span>
                          )}
                        </div>
                      )}

                      <h2 className="line-clamp-2 break-words font-display text-xl font-extrabold leading-snug tracking-[-0.02em] text-[var(--st-ink)]">
                        {item.name}
                      </h2>

                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="font-display text-[30px] font-extrabold leading-none tracking-[-0.03em] tabular-nums text-[var(--st-accent)]">
                          {formatMoney(item.price, store.currency)}
                        </span>
                        {item.compareAtPrice !== null && item.compareAtPrice > item.price && (
                          <span className="text-sm text-[var(--st-muted)] line-through tabular-nums">
                            {formatMoney(item.compareAtPrice, store.currency)}
                          </span>
                        )}
                      </div>

                      {item.description && (
                        <p className="line-clamp-2 break-words text-sm leading-relaxed text-[var(--st-muted)]">
                          {item.description}
                        </p>
                      )}
                    </div>
                  </button>

                  {/* Acciones de la tarjeta */}
                  <div className="flex items-center gap-2 px-5 pb-5 pt-0">
                    <button
                      type="button"
                      onClick={() => openProduct(item)}
                      className={`bz-press inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full border border-[var(--st-line)] bg-[var(--st-raised)] px-4 text-sm font-bold text-[var(--st-ink)] transition-colors hover:border-[var(--st-accent)] ${
                        item.whatsappUrl ? 'shrink-0' : 'w-full'
                      }`}
                    >
                      Ver más
                    </button>
                    {item.whatsappUrl && (
                      <a
                        href={item.whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="bz-press inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-[#16a34a] px-4 text-sm font-extrabold text-white transition-colors hover:bg-[#15803d]"
                      >
                        <MessageCircle className="size-4 shrink-0" aria-hidden />
                        <span>Pedir</span>
                      </a>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </main>

      {/* Pie con sello discreto de BLITZR */}
      <footer className="mt-10 border-t border-[var(--st-line)] px-4 py-7 text-center">
        <p className="text-xs text-[var(--st-muted)]">Catálogo público de {store.name}</p>
        <div className="mt-2.5 flex justify-center">
          <a
            href={refHref}
            className="inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-xs font-medium text-[var(--st-muted)] transition-colors hover:text-[var(--st-ink)]"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
              <polygon points="12,2.5 22,20.5 2,20.5" fill="#eba463" />
            </svg>
            <span>Hecho con BLITZR</span>
          </a>
        </div>
      </footer>

      {/* Hoja / detalle del producto con botón verde fijo abajo en celular */}
      {selectedItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="store-product-title"
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
        >
          <div
            onClick={closeProduct}
            className="fixed inset-0 bg-[var(--st-backdrop)] backdrop-blur-sm"
            aria-hidden
          />

          <div className="bz-sheet relative z-10 flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[28px] border border-[var(--st-line)] bg-[var(--st-surface)] text-[var(--st-ink)] sm:max-w-2xl sm:rounded-[28px]">
            {/* Barra superior de la hoja */}
            <div className="flex items-center justify-between gap-3 border-b border-[var(--st-line)] px-5 py-3.5">
              <span className="truncate text-xs font-bold uppercase tracking-[0.1em] text-[var(--st-muted)]">
                {store.name}
              </span>
              <button
                type="button"
                onClick={closeProduct}
                aria-label="Cerrar detalle"
                className="bz-press inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--st-line)] bg-[var(--st-raised)] text-[var(--st-ink)]"
              >
                <X className="size-5" aria-hidden />
              </button>
            </div>

            {/* Contenido deslizable */}
            <div className="flex-1 overflow-y-auto">
              {/* Galería de fotos grande */}
              <div className="relative aspect-[4/3] w-full bg-[var(--st-img-bg)]">
                {selectedItem.imageUrls[modalPhotoIdx] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={selectedItem.imageUrls[modalPhotoIdx]}
                    alt={selectedItem.name}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center">
                    <Package className="size-12 text-[var(--st-muted)] opacity-50" aria-hidden />
                  </div>
                )}

                {selectedItem.imageUrls.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setModalPhotoIdx((prev) =>
                          prev === 0 ? selectedItem.imageUrls.length - 1 : prev - 1
                        )
                      }
                      aria-label="Foto anterior"
                      className="bz-press absolute left-3 top-1/2 inline-flex size-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-black/65 text-white backdrop-blur-sm"
                    >
                      <ChevronLeft className="size-5" aria-hidden />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setModalPhotoIdx((prev) => (prev + 1) % selectedItem.imageUrls.length)
                      }
                      aria-label="Foto siguiente"
                      className="bz-press absolute right-3 top-1/2 inline-flex size-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-black/65 text-white backdrop-blur-sm"
                    >
                      <ChevronRight className="size-5" aria-hidden />
                    </button>
                  </>
                )}
              </div>

              {selectedItem.imageUrls.length > 1 && (
                <div className="flex gap-2 overflow-x-auto border-b border-[var(--st-line)] px-5 py-3">
                  {selectedItem.imageUrls.map((url, idx) => (
                    <button
                      key={url + idx}
                      type="button"
                      onClick={() => setModalPhotoIdx(idx)}
                      aria-label={`Ver foto ${idx + 1}`}
                      className={`relative size-14 shrink-0 cursor-pointer overflow-hidden rounded-[14px] border-2 transition-opacity ${
                        idx === modalPhotoIdx
                          ? 'border-[var(--st-accent)] opacity-100'
                          : 'border-transparent opacity-60 hover:opacity-90'
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={url} alt="" className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              )}

              {/* Información del artículo */}
              <div className="space-y-4 p-5 sm:p-6">
                {(selectedItem.condition || selectedItem.stock || selectedItem.durationMinutes) && (
                  <div className="flex flex-wrap items-center gap-2">
                    {selectedItem.condition && (
                      <span className="rounded-full border border-[var(--st-line)] bg-[var(--st-raised)] px-3 py-1 text-xs font-semibold text-[var(--st-ink)]">
                        {selectedItem.condition}
                      </span>
                    )}
                    {selectedItem.stock && (
                      <span className="rounded-full bg-[var(--st-accent-bg)] px-3 py-1 text-xs font-bold text-[var(--st-accent)]">
                        Existencias: {selectedItem.stock}
                      </span>
                    )}
                    {selectedItem.durationMinutes && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[var(--st-line)] bg-[var(--st-raised)] px-3 py-1 text-xs font-medium text-[var(--st-muted)]">
                        <Clock className="size-3.5" aria-hidden />
                        {selectedItem.durationMinutes} min
                      </span>
                    )}
                  </div>
                )}

                <h2
                  id="store-product-title"
                  className="break-words font-display text-[clamp(24px,7vw,32px)] font-extrabold leading-[1.08] tracking-[-0.03em] text-[var(--st-ink)]"
                >
                  {selectedItem.name}
                </h2>

                <div className="flex flex-wrap items-baseline gap-2.5">
                  <span className="font-display text-[36px] font-extrabold leading-none tracking-[-0.035em] tabular-nums text-[var(--st-accent)]">
                    {formatMoney(selectedItem.price, store.currency)}
                  </span>
                  {selectedItem.compareAtPrice !== null &&
                    selectedItem.compareAtPrice > selectedItem.price && (
                      <span className="text-base text-[var(--st-muted)] line-through tabular-nums">
                        {formatMoney(selectedItem.compareAtPrice, store.currency)}
                      </span>
                    )}
                </div>

                {selectedItem.description && (
                  <p className="whitespace-pre-line break-words text-sm leading-relaxed text-[var(--st-muted)] sm:text-base">
                    {selectedItem.description}
                  </p>
                )}

                {selectedItem.sellingPoints.length > 0 && (
                  <div className="rounded-[20px] border border-[var(--st-line)] bg-[var(--st-raised)] p-4">
                    <p className="text-xs font-bold uppercase tracking-[0.08em] text-[var(--st-accent)]">
                      Destacado
                    </p>
                    <ul className="mt-2 space-y-1.5 text-sm text-[var(--st-ink)]">
                      {selectedItem.sellingPoints.map((point, idx) => (
                        <li key={idx} className="break-words">
                          • {point}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {selectedItem.facts.length > 0 && (
                  <div className="border-t border-[var(--st-line)] pt-4">
                    <p className="text-xs font-bold uppercase tracking-[0.08em] text-[var(--st-muted)]">
                      Detalles
                    </p>
                    <ul className="mt-2 space-y-1.5 text-sm text-[var(--st-muted)]">
                      {selectedItem.facts.map((fact, idx) => (
                        <li key={idx} className="break-words">
                          {fact}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>

            {/* Botón verde fijo abajo al abrir un producto (solo si hay WhatsApp conectado) */}
            {selectedItem.whatsappUrl && (
              <div className="sticky bottom-0 border-t border-[var(--st-line)] bg-[var(--st-glass)] px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur-xl">
                <a
                  href={selectedItem.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bz-press inline-flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-full bg-[#16a34a] px-6 text-base font-extrabold text-white shadow-[0_12px_30px_-10px_rgba(22,163,74,0.65)] transition-colors hover:bg-[#15803d]"
                >
                  <MessageCircle className="size-5 shrink-0" aria-hidden />
                  <span>Pedir por WhatsApp</span>
                </a>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
