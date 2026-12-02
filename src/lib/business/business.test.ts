import { describe, expect, it } from 'vitest'
import { MODULE_KEYS, normalizeModules } from './modules'
import { NICHES, getNiche } from './niches'
import { can, canAssignRole } from './permissions'
import { createBusinessInput, slugify } from './service'

describe('módulos', () => {
  it('normaliza: quita desconocidos y duplicados, respeta el orden del catálogo', () => {
    expect(normalizeModules(['agenda', 'xyz', 'marketing', 'agenda'])).toEqual(['marketing', 'agenda'])
  })
})

describe('plantillas de giro', () => {
  it('todas usan módulos válidos y claves únicas', () => {
    const keys = new Set<string>()
    for (const n of NICHES) {
      expect(keys.has(n.key)).toBe(false)
      keys.add(n.key)
      n.modules.forEach((m) => expect(MODULE_KEYS).toContain(m))
      expect(n.closingFields.length).toBeGreaterThan(0)
    }
  })
  it('un giro desconocido cae en "general"', () => {
    expect(getNiche('no-existe').key).toBe('general')
  })
  it('los giros de servicios traen agenda y los de productos traen pedidos', () => {
    expect(getNiche('consultorio').modules).toContain('agenda')
    expect(getNiche('tienda').modules).toContain('pedidos')
  })
})

describe('permisos', () => {
  it('solo el dueño maneja la facturación', () => {
    expect(can('OWNER', 'billing.manage')).toBe(true)
    expect(can('ADMIN', 'billing.manage')).toBe(false)
  })
  it('el operador ve pedidos pero no contactos', () => {
    expect(can('OPERATOR', 'orders.view')).toBe(true)
    expect(can('OPERATOR', 'contacts.view')).toBe(false)
  })
  it('un admin no puede crear dueños ni un vendedor invitar', () => {
    expect(canAssignRole('ADMIN', 'OWNER')).toBe(false)
    expect(canAssignRole('ADMIN', 'SELLER')).toBe(true)
    expect(canAssignRole('SELLER', 'SELLER')).toBe(false)
    expect(canAssignRole('OWNER', 'OWNER')).toBe(true)
  })
})

describe('alta de negocio', () => {
  it('slug sin acentos ni símbolos y único', () => {
    const a = slugify('Taller Mecánico "El Güero"')
    expect(a).toMatch(/^taller-mecanico-el-guero-[0-9a-f]{6}$/)
    expect(slugify('x')).not.toBe(slugify('x'))
  })
  it('limpia el WhatsApp y rechaza números inválidos', () => {
    expect(createBusinessInput.parse({ name: 'Mi tienda', nicheKey: 'tienda', whatsappNumber: '+52 1 55 1234 5678' }).whatsappNumber).toBe('5215512345678')
    expect(() => createBusinessInput.parse({ name: 'Mi tienda', nicheKey: 'tienda', whatsappNumber: '123' })).toThrow()
  })
})
