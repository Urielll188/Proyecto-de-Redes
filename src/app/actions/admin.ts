'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { giveClientAccess, NotEnoughCreditsError, recordPayment, registerClient, updateAgreement } from '@/lib/admin/clients'
import { getPlatformAdmin } from '@/lib/admin/session'
import { prisma } from '@/lib/prisma'

export interface FormResult {
  ok: boolean
  message: string
}

async function run(work: (adminId: string) => Promise<string>): Promise<FormResult> {
  const admin = await getPlatformAdmin()
  if (!admin) return { ok: false, message: 'Solo el equipo de BLITZR puede hacer esto.' }
  try {
    const message = await work(admin.id)
    revalidatePath('/admin', 'layout')
    return { ok: true, message }
  } catch (error) {
    if (error instanceof z.ZodError) return { ok: false, message: error.issues[0]?.message ?? 'Revisa los datos.' }
    if (error instanceof NotEnoughCreditsError) return { ok: false, message: error.message }
    console.error('[admin]', error)
    return { ok: false, message: 'No se pudo guardar. Intenta de nuevo.' }
  }
}

export async function registerClientAction(_: FormResult | null, form: FormData): Promise<FormResult> {
  let id = ''
  const result = await run(async (adminId) => {
    id = (await registerClient(prisma, adminId, Object.fromEntries(form))).id
    return 'Negocio registrado.'
  })
  if (result.ok) redirect(`/admin/negocios/${id}`)
  return result
}

export async function recordPaymentAction(_: FormResult | null, form: FormData): Promise<FormResult> {
  return run(async (adminId) => {
    await recordPayment(prisma, adminId, Object.fromEntries(form))
    return 'Pago guardado.'
  })
}

export async function updateAgreementAction(_: FormResult | null, form: FormData): Promise<FormResult> {
  return run(async () => {
    await updateAgreement(prisma, Object.fromEntries(form))
    return 'Acuerdo guardado.'
  })
}

export async function giveAccessAction(_: FormResult | null, form: FormData): Promise<FormResult> {
  return run(async (adminId) => {
    const { businessId, email } = z
      .object({ businessId: z.uuid(), email: z.string().trim().toLowerCase().pipe(z.email('Escribe un correo válido')) })
      .parse(Object.fromEntries(form))
    await giveClientAccess(prisma, businessId, adminId, email)
    return `Listo. ${email} ya puede entrar con Google y verá este negocio.`
  })
}
