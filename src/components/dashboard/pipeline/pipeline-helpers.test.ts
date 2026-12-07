import { describe, expect, it } from 'vitest'
import {
  ACTIVE_PIPELINE_STAGES,
  LOST_PIPELINE_STAGE,
  conversationHrefForContact,
  getNextPipelineStage,
  getPreviousPipelineStage,
  groupContactsByStage,
} from './pipeline-helpers'

describe('embudo de ventas (helpers)', () => {
  it('mantiene el orden de etapas activas y PERDIDO aparte', () => {
    expect(ACTIVE_PIPELINE_STAGES).toEqual([
      'NUEVO',
      'CONTACTADO',
      'INTERESADO',
      'NEGOCIANDO',
      'CLIENTE',
    ])
    expect(LOST_PIPELINE_STAGE).toBe('PERDIDO')
  })

  it('calcula correctamente la etapa anterior y siguiente', () => {
    expect(getPreviousPipelineStage('NUEVO')).toBeNull()
    expect(getNextPipelineStage('NUEVO')).toBe('CONTACTADO')
    expect(getPreviousPipelineStage('INTERESADO')).toBe('CONTACTADO')
    expect(getNextPipelineStage('INTERESADO')).toBe('NEGOCIANDO')
    expect(getPreviousPipelineStage('CLIENTE')).toBe('NEGOCIANDO')
    expect(getNextPipelineStage('CLIENTE')).toBeNull()
    expect(getPreviousPipelineStage('PERDIDO')).toBeNull()
    expect(getNextPipelineStage('PERDIDO')).toBeNull()
  })

  it('agrupa contactos por etapa sin mezclar activos con perdidos', () => {
    const grouped = groupContactsByStage([
      { id: '1', stage: 'NUEVO' as const },
      { id: '2', stage: 'INTERESADO' as const },
      { id: '3', stage: 'INTERESADO' as const },
      { id: '4', stage: 'PERDIDO' as const },
    ])

    expect(grouped.NUEVO.map((c) => c.id)).toEqual(['1'])
    expect(grouped.CONTACTADO).toEqual([])
    expect(grouped.INTERESADO.map((c) => c.id)).toEqual(['2', '3'])
    expect(grouped.NEGOCIANDO).toEqual([])
    expect(grouped.CLIENTE).toEqual([])
    expect(grouped.PERDIDO.map((c) => c.id)).toEqual(['4'])
  })

  it('construye el enlace directo a la conversación del contacto', () => {
    expect(conversationHrefForContact('abc-123')).toBe(
      '/dashboard/conversaciones?contactId=abc-123'
    )
  })
})
