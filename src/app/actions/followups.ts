'use server'

import { revalidatePath } from 'next/cache'
import type { FormResult } from '@/app/actions/admin'
import { BusinessAccessError, requireBusiness } from '@/lib/business/context'
import { followUpForm } from '@/lib/followups/settings'
import { prisma } from '@/lib/prisma'

export async function saveFollowUpsAction(_: FormResult | null, form: FormData): Promise<FormResult> {
  try {
    const { business } = await requireBusiness({ permission: 'campaigns.manage', module: 'seguimiento' })
    const parsed = followUpForm.safeParse({ enabled: form.get('enabled') === 'on', first: form.get('first'), second: form.get('second') })
    if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message }
    const current = business.settings && typeof business.settings === 'object' && !Array.isArray(business.settings) ? business.settings : {}
    await prisma.business.update({ where: { id: business.id }, data: { settings: { ...current, seguimiento: parsed.data } } })
    revalidatePath('/dashboard/seguimiento')
    return { ok: true, message: parsed.data.enabled ? 'Guardado. El seguimiento está encendido.' : 'Guardado. El seguimiento está apagado.' }
  } catch (error) {
    if (error instanceof BusinessAccessError) return { ok: false, message: error.message }
    console.error('[saveFollowUpsAction]', error)
    return { ok: false, message: 'No se pudo guardar. Intenta de nuevo.' }
  }
}
