import { describe, expect, it } from 'vitest'
import {
  createContactInput,
  extractAiAlert,
  needsHumanAttention,
  normalizePhone,
  updateContactInput,
} from './contacts'

describe('CRM contactos', () => {
  it('normaliza teléfonos E.164 sin símbolo + y rechaza teléfonos cortos', () => {
    expect(normalizePhone('+52 (55) 1234-5678')).toBe('525512345678')
    const ok = createContactInput.parse({
      phone: '+52 1 55 9876 5432',
      name: 'Carlos',
      tags: ['VIP', 'vip', '  Urgente '],
    })
    expect(ok.phone).toBe('5215598765432')
    expect(ok.tags).toEqual(['vip', 'urgente'])

    expect(() => createContactInput.parse({ phone: '12345' })).toThrow()
  })

  it('valida actualización de etapa, bandera optedOut e interruptor aiEnabled', () => {
    const patch = updateContactInput.parse({
      stage: 'NEGOCIANDO',
      optedOut: true,
      aiEnabled: false,
      notes: 'Pidió cotización formal',
    })
    expect(patch.stage).toBe('NEGOCIANDO')
    expect(patch.optedOut).toBe(true)
    expect(patch.aiEnabled).toBe(false)
  })

  it('identifica chats que requieren atención humana y alertas de cierre de la IA', () => {
    expect(needsHumanAttention({ aiEnabled: false, lastMessageDirection: 'ENTRANTE' })).toBe(true)
    expect(needsHumanAttention({ aiEnabled: false, lastMessageDirection: 'SALIENTE' })).toBe(false)
    expect(needsHumanAttention({ aiEnabled: true, lastMessageDirection: 'ENTRANTE' })).toBe(false)
    expect(needsHumanAttention({ aiEnabled: null, lastMessageDirection: 'ENTRANTE' })).toBe(false)

    expect(extractAiAlert('LISTO PARA CERRAR: 3 rollos para Puebla')).toBe('READY_TO_CLOSE')
    expect(extractAiAlert('PASADO A HUMANO: pide factura especial')).toBe('HANDOFF')
    expect(extractAiAlert('Cliente regular')).toBeNull()
  })
})
