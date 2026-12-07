import type { ContactStage } from '@prisma/client'

/** Etapas activas del embudo de ventas en orden de avance. */
export const ACTIVE_PIPELINE_STAGES: readonly ContactStage[] = [
  'NUEVO',
  'CONTACTADO',
  'INTERESADO',
  'NEGOCIANDO',
  'CLIENTE',
]

/** Etapa de contactos perdidos, mostrada aparte del embudo principal. */
export const LOST_PIPELINE_STAGE: ContactStage = 'PERDIDO'

export const ALL_PIPELINE_STAGES: readonly ContactStage[] = [
  ...ACTIVE_PIPELINE_STAGES,
  LOST_PIPELINE_STAGE,
]

export function getPreviousPipelineStage(stage: ContactStage): ContactStage | null {
  const index = ACTIVE_PIPELINE_STAGES.indexOf(stage)
  if (index <= 0) return null
  return ACTIVE_PIPELINE_STAGES[index - 1]
}

export function getNextPipelineStage(stage: ContactStage): ContactStage | null {
  const index = ACTIVE_PIPELINE_STAGES.indexOf(stage)
  if (index === -1 || index >= ACTIVE_PIPELINE_STAGES.length - 1) return null
  return ACTIVE_PIPELINE_STAGES[index + 1]
}

export function groupContactsByStage<T extends { stage: ContactStage }>(
  contacts: readonly T[]
): Record<ContactStage, T[]> {
  const grouped: Record<ContactStage, T[]> = {
    NUEVO: [],
    CONTACTADO: [],
    INTERESADO: [],
    NEGOCIANDO: [],
    CLIENTE: [],
    PERDIDO: [],
  }
  for (const contact of contacts) {
    grouped[contact.stage].push(contact)
  }
  return grouped
}

export function conversationHrefForContact(contactId: string): string {
  return `/dashboard/conversaciones?contactId=${encodeURIComponent(contactId)}`
}
