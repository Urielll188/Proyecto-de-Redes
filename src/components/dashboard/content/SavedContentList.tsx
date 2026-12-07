'use client'

import { useState } from 'react'
import { ChevronDown, Copy, Download } from 'lucide-react'
import { toast } from 'sonner'

export interface SavedItem {
  id: string
  title: string
  date: string
  image: string | null
  isPack: boolean
  texts: { label: string; text: string }[]
}

const fecha = (iso: string) =>
  new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso))

export function SavedContentList({ items }: { items: SavedItem[] }) {
  const [open, setOpen] = useState<string | null>(items[0]?.id ?? null)

  if (!items.length) {
    return (
      <section className="rounded-[28px] border border-dashed border-line bg-surface/90 px-6 py-12 text-center">
        <p className="font-display text-xl font-extrabold text-foreground">Todavía no creas contenido</p>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted">Elige un producto en Crear contenido y la IA te arma todo para publicar.</p>
      </section>
    )
  }

  return (
    <ul className="bz-stagger space-y-3">
      {items.map((item) => {
        const isOpen = open === item.id
        return (
          <li key={item.id} className="overflow-hidden rounded-[28px] border border-line bg-surface/90">
            <button
              type="button"
              onClick={() => setOpen(isOpen ? null : item.id)}
              aria-expanded={isOpen}
              className="flex w-full cursor-pointer items-center gap-3 p-[14px] text-left"
            >
              {item.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.image} alt="" loading="lazy" className="size-16 shrink-0 rounded-[16px] border border-line object-cover" />
              ) : (
                <span className="size-16 shrink-0 rounded-[16px] border border-line bg-raised" />
              )}
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 font-display text-base font-extrabold text-foreground">{item.title}</span>
                <span className="text-sm text-muted">{fecha(item.date)}</span>
              </span>
              <ChevronDown className={`size-5 shrink-0 text-muted transition ${isOpen ? 'rotate-180' : ''}`} aria-hidden />
            </button>
            {isOpen && (
              <div className="space-y-4 border-t border-line p-[18px]">
                {item.image && item.isPack && (
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={`${item.image}&d=1`}
                      className="bz-press inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-raised px-4 text-sm font-bold text-foreground"
                    >
                      <Download className="size-4" aria-hidden /> Imagen de publicación
                    </a>
                    <a
                      href={`${item.image.replace('f=feed', 'f=historia')}&d=1`}
                      className="bz-press inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-raised px-4 text-sm font-bold text-foreground"
                    >
                      <Download className="size-4" aria-hidden /> Imagen de estado
                    </a>
                  </div>
                )}
                {item.texts.map((t) => (
                  <div key={t.label}>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-foreground">{t.label}</h3>
                      <button
                        type="button"
                        onClick={() =>
                          void navigator.clipboard.writeText(t.text).then(
                            () => toast.success('Copiado.'),
                            () => toast.error('No se pudo copiar.')
                          )
                        }
                        className="bz-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full bg-foreground px-4 text-sm font-extrabold text-background"
                      >
                        <Copy className="size-4" aria-hidden /> Copiar
                      </button>
                    </div>
                    <p className="whitespace-pre-wrap rounded-[18px] border border-line bg-raised p-4 text-[15px] leading-relaxed text-foreground">
                      {t.text}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
