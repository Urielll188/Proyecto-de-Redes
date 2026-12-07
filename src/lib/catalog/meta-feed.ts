import type { PublicStoreData } from './public-store'

/**
 * Catálogo para Facebook e Instagram (formato de "lista de datos" de Meta Commerce Manager).
 * El dueño pega el enlace una vez en Commerce Manager y Meta lo vuelve a leer solo cada día:
 * sus productos aparecen en la tienda de su Página e Instagram y se pueden usar en anuncios.
 * Solo entran productos con foto (Meta los rechaza sin imagen).
 */

const COLUMNS = ['id', 'title', 'description', 'availability', 'condition', 'price', 'link', 'image_link', 'additional_image_link', 'brand'] as const

function csvCell(value: string): string {
  const clean = value.replace(/\r?\n+/g, ' ').trim()
  return /[",]/.test(clean) ? `"${clean.replace(/"/g, '""')}"` : clean
}

export function metaCondition(condition: string | null): 'new' | 'used' | 'refurbished' {
  const c = (condition ?? '').toLowerCase()
  if (/reacond|refurb/.test(c)) return 'refurbished'
  if (/usad|segunda|seminuev|used/.test(c)) return 'used'
  return 'new'
}

function availability(stock: string | null): 'in stock' | 'out of stock' {
  const s = (stock ?? '').trim().toLowerCase()
  return s === '0' || /agotad|sin existencia/.test(s) ? 'out of stock' : 'in stock'
}

export function buildMetaCatalogCsv(store: PublicStoreData, appUrl: string): string {
  const base = appUrl.replace(/\/$/, '')
  const link = `${base}/t/${store.slug}`
  const rows = store.offerings
    .filter((o) => o.imageUrls.length > 0 && o.price > 0)
    .map((o) => {
      const description = (o.description?.trim() || [o.condition, ...o.sellingPoints, ...o.facts].filter(Boolean).join('. ') || o.name).slice(0, 5000)
      return [
        o.id,
        o.name.slice(0, 150),
        description,
        availability(o.stock),
        metaCondition(o.condition),
        `${o.price.toFixed(2)} ${store.currency}`,
        link,
        o.imageUrls[0],
        o.imageUrls.slice(1, 10).join(','),
        store.name.slice(0, 100),
      ]
        .map((v) => csvCell(String(v)))
        .join(',')
    })
  return [COLUMNS.join(','), ...rows].join('\n') + '\n'
}
