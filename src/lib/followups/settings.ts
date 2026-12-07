import { z } from 'zod'

export const DEFAULT_MESSAGES = {
  first: 'Hola {nombre}, ¿pudiste revisar la información? Si tienes alguna duda, con gusto te ayudo.',
  second: 'Hola {nombre}, te escribo por última vez para saber si todavía te interesa. Si prefieres que no te escriba, responde BAJA.',
}

const message = (fallback: string) => z.string().trim().min(10, 'El mensaje es muy corto').max(600, 'El mensaje es muy largo').catch(fallback)

const schema = z.object({
  enabled: z.boolean().catch(false),
  first: message(DEFAULT_MESSAGES.first),
  second: message(DEFAULT_MESSAGES.second),
})

export type FollowUpSettings = z.infer<typeof schema>

/** Lee Business.settings.seguimiento; apagado mientras el dueño no lo encienda. */
export function readFollowUpSettings(settings: unknown): FollowUpSettings {
  const raw = settings && typeof settings === 'object' && 'seguimiento' in settings ? settings.seguimiento : {}
  return schema.parse(raw && typeof raw === 'object' ? raw : {})
}

export const followUpForm = z.object({
  enabled: z.boolean(),
  first: z.string().trim().min(10, 'El primer mensaje es muy corto').max(600, 'El primer mensaje es muy largo'),
  second: z.string().trim().min(10, 'El segundo mensaje es muy corto').max(600, 'El segundo mensaje es muy largo'),
})

/** Cambia {nombre}. Con personas usa solo el primer nombre; con negocios, el nombre completo. */
export function fillMessage(template: string, name: string | null, firstOnly = true): string {
  const value = firstOnly ? name?.trim().split(/\s+/)[0] : name?.trim()
  return value ? template.replaceAll('{nombre}', value) : template.replace(/\s*\{nombre\}/g, '')
}
