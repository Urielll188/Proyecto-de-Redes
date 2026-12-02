import type { MemberRole } from '@prisma/client'

/** Acciones que se controlan por rol. */
export const PERMISSIONS = {
  'business.edit': ['OWNER', 'ADMIN'],
  'business.delete': ['OWNER'],
  'billing.manage': ['OWNER'],
  'members.manage': ['OWNER', 'ADMIN'],
  'modules.manage': ['OWNER', 'ADMIN'],
  'whatsapp.connect': ['OWNER', 'ADMIN'],
  'catalog.edit': ['OWNER', 'ADMIN'],
  'marketing.publish': ['OWNER', 'ADMIN', 'SELLER'],
  'contacts.view': ['OWNER', 'ADMIN', 'SELLER'],
  'contacts.edit': ['OWNER', 'ADMIN', 'SELLER'],
  'campaigns.manage': ['OWNER', 'ADMIN'],
  'orders.view': ['OWNER', 'ADMIN', 'SELLER', 'OPERATOR'],
  'orders.edit': ['OWNER', 'ADMIN', 'SELLER', 'OPERATOR'],
  'appointments.view': ['OWNER', 'ADMIN', 'SELLER', 'OPERATOR'],
  'appointments.edit': ['OWNER', 'ADMIN', 'SELLER'],
  'reports.view': ['OWNER', 'ADMIN'],
} as const satisfies Record<string, readonly MemberRole[]>

export type Permission = keyof typeof PERMISSIONS

export function can(role: MemberRole, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly MemberRole[]).includes(role)
}

export const ROLE_LABELS: Record<MemberRole, string> = {
  OWNER: 'Dueño',
  ADMIN: 'Administrador',
  SELLER: 'Vendedor',
  OPERATOR: 'Operador (entregas / atención)',
}

/** Un miembro solo puede asignar roles de menor o igual nivel que el suyo; nadie más que el dueño crea dueños. */
const RANK: Record<MemberRole, number> = { OWNER: 3, ADMIN: 2, SELLER: 1, OPERATOR: 1 }
export function canAssignRole(actor: MemberRole, target: MemberRole): boolean {
  if (!can(actor, 'members.manage')) return false
  if (target === 'OWNER') return actor === 'OWNER'
  return RANK[actor] >= RANK[target]
}
