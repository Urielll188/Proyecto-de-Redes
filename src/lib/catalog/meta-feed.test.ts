import { describe, expect, it } from 'vitest'
import { buildMetaCatalogCsv, metaCondition } from './meta-feed'
import type { PublicStoreData } from './public-store'

const offering = (over: Partial<PublicStoreData['offerings'][number]>) => ({
  id: 'o1',
  type: 'PRODUCT' as const,
  name: 'Cien años de soledad',
  description: 'Edición de bolsillo, "como nueva", sin rayas',
  price: 120,
  compareAtPrice: null,
  durationMinutes: null,
  imageUrls: ['https://x.mx/a.jpg', 'https://x.mx/b.jpg'],
  condition: 'Usado, buen estado',
  stock: '1',
  facts: [],
  sellingPoints: [],
  whatsappUrl: null,
  ...over,
})

const store = (offerings: PublicStoreData['offerings']): PublicStoreData => ({
  slug: 'remate',
  name: 'Remate de libros',
  description: null,
  currency: 'MXN',
  serviceAreas: [],
  connectedWhatsappPhone: null,
  ogImages: [],
  offerings,
})

describe('catálogo para Facebook e Instagram', () => {
  it('arma las columnas que pide Meta, con precio, estado y comillas bien escapadas', () => {
    const csv = buildMetaCatalogCsv(store([offering({})]), 'https://app.mx/')
    const [head, row] = csv.trim().split('\n')
    expect(head).toBe('id,title,description,availability,condition,price,link,image_link,additional_image_link,brand')
    expect(row).toBe(
      'o1,Cien años de soledad,"Edición de bolsillo, ""como nueva"", sin rayas",in stock,used,120.00 MXN,https://app.mx/t/remate,https://x.mx/a.jpg,https://x.mx/b.jpg,Remate de libros'
    )
  })

  it('deja fuera productos sin foto o sin precio, y marca agotados', () => {
    const csv = buildMetaCatalogCsv(
      store([offering({ id: 'sinfoto', imageUrls: [] }), offering({ id: 'gratis', price: 0 }), offering({ id: 'agotado', stock: '0' })]),
      'https://app.mx'
    )
    const rows = csv.trim().split('\n').slice(1)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toContain('agotado')
    expect(rows[0]).toContain('out of stock')
  })

  it('reconoce el estado del producto', () => {
    expect(metaCondition('Nuevo')).toBe('new')
    expect(metaCondition('Seminuevo')).toBe('used')
    expect(metaCondition('Reacondicionado')).toBe('refurbished')
    expect(metaCondition(null)).toBe('new')
  })
})
