import 'server-only'
import { cookies } from 'next/headers'
import type { Business, MemberRole, User } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { createClient } from '@/utils/supabase/server'
import { can, type Permission } from './permissions'
import { hasModule, type ModuleKey } from './modules'

/** Cookie con el negocio que el usuario tiene abierto en el panel. */
export const ACTIVE_BUSINESS_COOKIE = 'blitzr_business'

export interface BusinessContext {
  user: User
  business: Business
  role: MemberRole
}

export class BusinessAccessError extends Error {
  constructor(
    public readonly code: 'NO_SESSION' | 'NO_BUSINESS' | 'FORBIDDEN' | 'MODULE_DISABLED',
    message: string
  ) {
    super(message)
  }

  get status(): number {
    return this.code === 'NO_SESSION' ? 401 : this.code === 'NO_BUSINESS' ? 404 : 403
  }
}

/**
 * Resuelve usuario + negocio activo + rol para la petición actual.
 * El negocio sale de la cookie solo si el usuario es miembro; si no, el primero al que pertenece.
 * Devuelve null si no hay sesión o el usuario aún no tiene negocio (→ onboarding).
 */
export async function getBusinessContext(): Promise<BusinessContext | null> {
  const supabase = await createClient()
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser()
  if (!authUser) return null

  const user = await prisma.user.findUnique({ where: { supabaseAuthId: authUser.id } })
  if (!user) return null

  const requested = (await cookies()).get(ACTIVE_BUSINESS_COOKIE)?.value
  const memberships = await prisma.businessMember.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: 'asc' },
    include: { business: true },
  })
  if (memberships.length === 0) return null

  const active = memberships.find((m) => m.businessId === requested) ?? memberships[0]
  return { user, business: active.business, role: active.role }
}

/** Igual que getBusinessContext, pero lanza BusinessAccessError si falta algo. */
export async function requireBusiness(options: { permission?: Permission; module?: ModuleKey } = {}): Promise<BusinessContext> {
  const ctx = await getBusinessContext()
  if (!ctx) throw new BusinessAccessError('NO_BUSINESS', 'Inicia sesión y crea o elige un negocio.')
  if (options.permission && !can(ctx.role, options.permission)) {
    throw new BusinessAccessError('FORBIDDEN', 'Tu rol no tiene permiso para esta acción.')
  }
  if (options.module && !hasModule(ctx.business.enabledModules, options.module)) {
    throw new BusinessAccessError('MODULE_DISABLED', 'Este módulo no está activo en tu negocio.')
  }
  return ctx
}
