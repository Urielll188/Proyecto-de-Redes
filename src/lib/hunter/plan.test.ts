import { describe, expect, it } from 'vitest'
import { buildHuntPrompt, hasEnoughContext, parseHuntPlan, readHuntPlan } from './plan'

const business = { name: 'Libros Bryan', description: 'Vendemos libros usados y nuevos en Iztapalapa, entrega en metro.', serviceAreas: ['Iztapalapa'], settings: {} }
const book = { name: 'Cien años de soledad', type: 'PRODUCT' as const, description: 'Usado, buen estado', price: '150', details: { condition: 'usado' } }

describe('plan del Cazador', () => {
  it('pide datos antes de gastar créditos si no sabe qué vende el negocio', () => {
    expect(hasEnoughContext({ ...business, description: null }, [])).toBe(false)
    expect(hasEnoughContext({ ...business, description: 'libros' }, [])).toBe(false)
    expect(hasEnoughContext(business, [])).toBe(true)
    expect(hasEnoughContext({ ...business, description: null }, [book])).toBe(true)
  })

  it('le pasa a la IA la descripción, la zona y los productos con sus datos', () => {
    const prompt = buildHuntPrompt(business, [book])
    expect(prompt).toContain('Vendemos libros usados')
    expect(prompt).toContain('Iztapalapa')
    expect(prompt).toContain('Cien años de soledad')
    expect(prompt).toContain('$150')
    expect(prompt).toContain('usado')
  })

  it('valida y recorta la respuesta, y la vuelve a leer desde los ajustes', () => {
    const raw = JSON.stringify({
      buyer: 'personas',
      summary: 'Estudiantes y lectores de Iztapalapa.',
      businesses: [{ query: 'papelería', why: 'Revenden libros escolares', message: 'Hola, {nombre}. Tengo libros.' }],
      places: [{ query: 'universidad', why: 'Estudiantes' }],
      facebookGroups: Array.from({ length: 12 }, (_, i) => `grupo ${i}`),
      postIdeas: ['Libros desde $80, escríbeme por WhatsApp', ''],
      hashtags: ['libros', '#LibrosCDMX basura', '#'],
      missing: [],
    })
    const plan = parseHuntPlan(raw, new Date('2026-12-06T08:00:00Z'))
    expect(plan.facebookGroups).toHaveLength(8)
    expect(plan.hashtags).toEqual(['#libros', '#LibrosCDMX'])
    expect(plan.postIdeas).toEqual(['Libros desde $80, escríbeme por WhatsApp'])
    expect(readHuntPlan({ seguimiento: {}, cazador: { plan } })).toEqual(plan)
    expect(readHuntPlan({})).toBeNull()
  })

  it('rechaza respuestas rotas', () => {
    expect(() => parseHuntPlan('no es json')).toThrow()
    expect(() => parseHuntPlan(JSON.stringify({ buyer: 'marcianos', summary: 'x' }))).toThrow()
  })
})
