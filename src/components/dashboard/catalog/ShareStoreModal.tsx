'use client'

import { useMemo, useState, type CSSProperties } from 'react'
import { Check, Copy, ExternalLink, Share2, X } from 'lucide-react'
import { buildStoreShareTemplates } from '@/lib/catalog/public-store'

interface ShareStoreModalProps {
  businessName: string
  businessSlug: string
  baseUrl?: string
  sampleProducts: string[]
  onClose: () => void
}

const CHANNEL_COLORS = ['#eba463', '#b9a4ff', '#5eead4']

export function ShareStoreModal({
  businessName,
  businessSlug,
  baseUrl,
  sampleProducts,
  onClose,
}: ShareStoreModalProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null)

  const storeUrl = useMemo(() => {
    const cleanBase =
      baseUrl?.trim().replace(/\/+$/, '') ||
      (typeof window !== 'undefined' ? window.location.origin : '')
    return cleanBase ? `${cleanBase}/t/${businessSlug}` : `/t/${businessSlug}`
  }, [baseUrl, businessSlug])

  const templates = useMemo(
    () =>
      buildStoreShareTemplates({
        businessName,
        storeUrl,
        sampleProducts,
      }),
    [businessName, storeUrl, sampleProducts]
  )

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKey(key)
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000)
    } catch {
      // Silencioso si el navegador bloquea el portapapeles
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-background/75 backdrop-blur-md sm:items-center sm:p-5">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Compartir mi tienda"
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-[32px] border border-line bg-surface shadow-2xl [animation:bz-sheet_.45s_cubic-bezier(.34,1.35,.5,1)_both] sm:rounded-[32px]"
      >
        <div className="mx-auto mt-2.5 h-1.5 w-12 shrink-0 rounded-full bg-line sm:hidden" aria-hidden />

        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className="bz-tint grid size-11 shrink-0 place-items-center rounded-[16px]"
              style={{ '--c': '#5eead4' } as CSSProperties}
            >
              <Share2 className="size-5" aria-hidden />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-xl font-extrabold text-foreground">
                Compartir mi tienda
              </h2>
              <p className="text-xs text-muted">
                Cualquier persona puede ver tus productos activos con foto y precio sin iniciar sesión.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="bz-press inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line bg-raised text-foreground"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5 pb-[max(24px,env(safe-area-inset-bottom))] sm:p-6">
          {/* Enlace directo */}
          <section className="space-y-3 rounded-[24px] border border-line bg-raised p-4">
            <p className="font-display text-sm font-bold text-foreground">
              Enlace de tu tienda pública
            </p>
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <input
                readOnly
                value={storeUrl}
                aria-label="Enlace de tu tienda pública"
                className="min-h-12 w-full flex-1 rounded-full border border-line bg-surface px-4 text-sm text-foreground focus:border-accent focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void copyText('url', storeUrl)}
                className="bz-press inline-flex min-h-12 w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full bg-foreground px-5 text-sm font-extrabold text-background sm:w-auto"
              >
                {copiedKey === 'url' ? (
                  <>
                    <Check className="size-4" aria-hidden />
                    Copiado
                  </>
                ) : (
                  <>
                    <Copy className="size-4" aria-hidden />
                    Copiar enlace
                  </>
                )}
              </button>
              <a
                href={`/t/${businessSlug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="bz-press inline-flex min-h-12 w-full shrink-0 items-center justify-center gap-2 rounded-full border border-line bg-surface px-5 text-sm font-bold text-foreground sm:w-auto"
              >
                <ExternalLink className="size-4" aria-hidden />
                Abrir tienda
              </a>
            </div>
          </section>

          {/* 3 textos listos */}
          <div className="space-y-3">
            <h3 className="font-display text-lg font-extrabold text-foreground">
              Textos listos para publicar
            </h3>
            <div className="bz-stagger grid grid-cols-1 gap-3 md:grid-cols-3">
              {templates.map((tpl, idx) => {
                const key = `tpl-${idx}`
                const accentColor = CHANNEL_COLORS[idx % CHANNEL_COLORS.length]
                return (
                  <article
                    key={tpl.channel}
                    className="flex flex-col justify-between gap-3 rounded-[24px] border border-line bg-raised p-4"
                  >
                    <div className="space-y-2">
                      <span
                        className="bz-tint inline-flex rounded-full px-3 py-1 text-[11px] font-bold"
                        style={{ '--c': accentColor } as CSSProperties}
                      >
                        {tpl.channel}
                      </span>
                      <p className="font-display text-base font-bold text-foreground">{tpl.title}</p>
                      <p className="whitespace-pre-wrap break-words text-xs leading-relaxed text-muted">
                        {tpl.text}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void copyText(key, tpl.text)}
                      className="bz-press inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-line bg-surface px-4 text-xs font-bold text-foreground"
                    >
                      {copiedKey === key ? (
                        <>
                          <Check className="size-4 text-accent" aria-hidden />
                          Texto copiado
                        </>
                      ) : (
                        <>
                          <Copy className="size-4" aria-hidden />
                          Copiar texto
                        </>
                      )}
                    </button>
                  </article>
                )
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
