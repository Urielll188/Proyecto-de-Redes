'use server'

import { cookies } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { createClient } from '@/utils/supabase/server'
import {
  ACTIVE_BUSINESS_COOKIE,
  BusinessAccessError,
  requireBusiness,
} from '@/lib/business/context'
import {
  createBusiness,
  createBusinessInput,
  getMemberRole,
  type CreateBusinessInput,
} from '@/lib/business/service'
import { normalizeModules } from '@/lib/business/modules'
import { can } from '@/lib/business/permissions'

const COOKIE_MAX_AGE = 60 * 60 * 24 * 365

async function setActiveBusinessCookie(businessId: string) {
  const store = await cookies()
  store.set(ACTIVE_BUSINESS_COOKIE, businessId, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: COOKIE_MAX_AGE,
  })
}

async function ensureAuthenticatedDbUser() {
  const supabase = await createClient()
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser()

  if (!authUser) {
    return null
  }

  const existing = await prisma.user.findUnique({
    where: { supabaseAuthId: authUser.id },
  })
  if (existing) return existing

  const email = (authUser.email || `${authUser.id}@blitzr.local`).toLowerCase()
  const name =
    (typeof authUser.user_metadata?.full_name === 'string' && authUser.user_metadata.full_name) ||
    (typeof authUser.user_metadata?.name === 'string' && authUser.user_metadata.name) ||
    email.split('@')[0]
  const avatarUrl =
    typeof authUser.user_metadata?.avatar_url === 'string' ? authUser.user_metadata.avatar_url : null

  return prisma.user.upsert({
    where: { email },
    update: { supabaseAuthId: authUser.id, name, avatarUrl },
    create: {
      email,
      supabaseAuthId: authUser.id,
      name,
      avatarUrl,
    },
  })
}

export async function switchBusinessAction(
  businessId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const dbUser = await ensureAuthenticatedDbUser()
    if (!dbUser) return { ok: false, error: 'Inicia sesión para cambiar de negocio.' }

    const role = await getMemberRole(prisma, dbUser.id, businessId)
    if (!role) return { ok: false, error: 'No perteneces a este negocio.' }

    await setActiveBusinessCookie(businessId)
    revalidatePath('/dashboard', 'layout')
    return { ok: true }
  } catch (err) {
    console.error('[switchBusinessAction]', err)
    return { ok: false, error: 'No se pudo cambiar el negocio activo.' }
  }
}

export async function createBusinessAction(
  rawInput: CreateBusinessInput
): Promise<{ ok: true; businessId: string } | { ok: false; error: string }> {
  try {
    const dbUser = await ensureAuthenticatedDbUser()
    if (!dbUser) return { ok: false, error: 'Tu sesión expiró. Inicia sesión de nuevo.' }

    const parsed = createBusinessInput.safeParse(rawInput)
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message || 'Revisa los datos del negocio.' }
    }

    const business = await createBusiness(prisma, dbUser.id, parsed.data)
    await setActiveBusinessCookie(business.id)
    revalidatePath('/dashboard', 'layout')
    return { ok: true, businessId: business.id }
  } catch (err) {
    console.error('[createBusinessAction]', err)
    return { ok: false, error: 'No se pudo crear el negocio. Intenta de nuevo.' }
  }
}

const updateBusinessSettingsSchema = z.object({
  name: z.string().trim().min(2, 'El nombre es muy corto').max(80),
  description: z.string().trim().max(2000).optional().nullable(),
  tone: z.string().trim().max(1000).optional().nullable(),
  whatsappNumber: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => (v ? v.replace(/\D/g, '') : null))
    .refine((v) => v === null || (v.length >= 10 && v.length <= 15), 'Número de WhatsApp inválido'),
  serviceAreas: z.array(z.string().trim().min(1).max(80)).max(50).optional(),
  currency: z.enum(['MXN', 'USD', 'COP', 'ARS', 'CLP', 'PEN', 'EUR']).optional(),
  timezone: z.string().trim().min(3).max(64).optional(),
  brandColor: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Color hexadecimal inválido')
    .optional()
    .nullable(),
  enabledModules: z.array(z.string()).optional(),
})

export type UpdateBusinessSettingsInput = z.input<typeof updateBusinessSettingsSchema>

export async function updateBusinessSettingsAction(
  rawInput: UpdateBusinessSettingsInput
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const ctx = await requireBusiness({ permission: 'business.edit' })
    const parsed = updateBusinessSettingsSchema.safeParse(rawInput)
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message || 'Datos inválidos.' }
    }

    const data = parsed.data
    let nextModules: string[] | undefined
    if (data.enabledModules !== undefined) {
      if (!can(ctx.role, 'modules.manage')) {
        return { ok: false, error: 'Tu rol no puede activar o desactivar módulos.' }
      }
      nextModules = normalizeModules(data.enabledModules)
    }

    await prisma.business.update({
      where: { id: ctx.business.id },
      data: {
        name: data.name,
        description: data.description || null,
        tone: data.tone || null,
        whatsappNumber: data.whatsappNumber,
        ...(data.serviceAreas !== undefined ? { serviceAreas: data.serviceAreas } : {}),
        ...(data.currency !== undefined ? { currency: data.currency } : {}),
        ...(data.timezone !== undefined ? { timezone: data.timezone } : {}),
        ...(data.brandColor !== undefined ? { brandColor: data.brandColor } : {}),
        ...(nextModules !== undefined ? { enabledModules: nextModules } : {}),
      },
    })

    revalidatePath('/dashboard', 'layout')
    revalidatePath('/dashboard/negocio')
    return { ok: true }
  } catch (err) {
    if (err instanceof BusinessAccessError) {
      return { ok: false, error: err.message }
    }
    console.error('[updateBusinessSettingsAction]', err)
    return { ok: false, error: 'No se pudo guardar la configuración.' }
  }
}
