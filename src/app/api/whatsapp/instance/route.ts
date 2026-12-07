import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { BusinessAccessError, requireBusiness } from '@/lib/business/context'
import { NO_CREDITS_MESSAGE } from '@/lib/billing/ai-credits'
import { EvolutionError } from '@/lib/whatsapp/evolution'
import { connectWhatsapp, disconnectWhatsapp, getWhatsappStatus } from '@/lib/whatsapp/instance-service'

export const dynamic = 'force-dynamic'

function fail(err: unknown) {
  if (err instanceof BusinessAccessError) {
    return NextResponse.json({ ok: false, error: err.message }, { status: err.status })
  }
  if (err instanceof EvolutionError) {
    console.error('[whatsapp-instance] Evolution', err.status, err.body)
    return NextResponse.json({ ok: false, error: 'El servidor de WhatsApp no respondió. Intenta de nuevo en un minuto.' }, { status: 502 })
  }
  console.error('[whatsapp-instance]', err instanceof Error ? err.message : err)
  return NextResponse.json({ ok: false, error: 'No se pudo completar la operación' }, { status: 500 })
}

/** Estado del WhatsApp del negocio activo. */
export async function GET() {
  try {
    const { business } = await requireBusiness({ permission: 'whatsapp.connect' })
    return NextResponse.json({ ok: true, whatsapp: await getWhatsappStatus(prisma, business.id) })
  } catch (err) {
    return fail(err)
  }
}

const connectBody = z.object({
  /** Opcional: número del teléfono para recibir un código de 8 dígitos en vez de escanear QR */
  phoneNumber: z
    .string()
    .transform((v) => v.replace(/\D/g, ''))
    .refine((v) => v.length >= 10 && v.length <= 15, 'Número inválido')
    .optional(),
})

/** Conecta (o reconecta) y devuelve el QR. */
export async function POST(req: NextRequest) {
  try {
    const { business } = await requireBusiness({ permission: 'whatsapp.connect' })
    if (business.creditsBalance < 1) return NextResponse.json({ ok: false, error: NO_CREDITS_MESSAGE }, { status: 402 })
    const body = connectBody.safeParse(await req.json().catch(() => ({})))
    if (!body.success) return NextResponse.json({ ok: false, error: body.error.issues[0]?.message }, { status: 400 })
    return NextResponse.json({ ok: true, whatsapp: await connectWhatsapp(prisma, business.id, undefined, body.data.phoneNumber) })
  } catch (err) {
    return fail(err)
  }
}

/** Cierra la sesión del teléfono. */
export async function DELETE() {
  try {
    const { business } = await requireBusiness({ permission: 'whatsapp.connect' })
    return NextResponse.json({ ok: true, whatsapp: await disconnectWhatsapp(prisma, business.id) })
  } catch (err) {
    return fail(err)
  }
}
