import { describe, expect, it } from 'vitest'
import { createOfferingInput, updateOfferingInput } from './offerings'

describe('catálogo (Offering)', () => {
  it('valida precios numéricos y con comas, rechaza negativos', () => {
    const ok = createOfferingInput.parse({
      name: 'Corte y barba',
      type: 'SERVICE',
      price: '350.50',
      compareAtPrice: '450',
      durationMinutes: '45',
      imageUrls: ['https://example.com/foto.jpg'],
    })
    expect(ok.price).toBe(350.5)
    expect(ok.compareAtPrice).toBe(450)
    expect(ok.durationMinutes).toBe(45)

    expect(() => createOfferingInput.parse({ name: 'X', price: 10 })).toThrow()
    expect(() => createOfferingInput.parse({ name: 'Producto', price: -5 })).toThrow()
  })

  it('rechaza URLs no http/https en imageUrls', () => {
    expect(() =>
      createOfferingInput.parse({
        name: 'Producto seguro',
        price: 100,
        imageUrls: ['javascript:alert(1)'],
      })
    ).toThrow()
  })

  it('permite limpiar compareAtPrice y durationMinutes en update', () => {
    const parsed = updateOfferingInput.parse({
      compareAtPrice: '',
      durationMinutes: null,
      isActive: false,
    })
    expect(parsed.compareAtPrice).toBeNull()
    expect(parsed.durationMinutes).toBeNull()
    expect(parsed.isActive).toBe(false)
  })
})
