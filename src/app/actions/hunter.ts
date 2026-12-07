'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import type { FormResult } from '@/app/actions/admin'
import { BusinessAccessError, requireBusiness, type BusinessContext } from '@/lib/business/context'
import { chargeCredits, refundCredits } from '@/lib/billing/ai-credits'
import { searchDenue, STATES } from '@/lib/hunter/denue'
import { buildHuntPrompt, geminiPlanGenerator, hasEnoughContext, parseHuntPlan } from '@/lib/hunter/plan'
import { MAX_DAILY } from '@/lib/hunter/run'
import { prisma } from '@/lib/prisma'

async function run(work: (ctx: BusinessContext) => Promise<FormResult>): Promise<FormResult> {
  try {
    const result = await work(await requireBusiness({ permission: 'campaigns.manage', module: 'cazador' }))
    revalidatePath('/dashboard/cazador')
    return result
  } catch (error) {
    if (error instanceof BusinessAccessError) return { ok: false, message: error.message }
    if (error instanceof z.ZodError) return { ok: false, message: error.issues[0]?.message ?? 'Revisa los datos.' }
    console.error('[cazador]', error)
    return { ok: false, message: 'No se pudo completar. Intenta de nuevo en un momento.' }
  }
}

const searchInput = z.object({
  query: z.string().trim().min(3, 'Escribe qué tipo de negocio buscas').max(60),
  state: z.coerce.number().int().min(1).max(STATES.length),
  municipality: z.string().trim().max(60),
  message: z.string().trim().min(20, 'El mensaje es muy corto').max(600, 'El mensaje es muy largo'),
  dailyLimit: z.coerce.number().int().min(1, 'Mínimo 1 al día').max(MAX_DAILY, `Máximo ${MAX_DAILY} al día`),
})

/** Busca negocios y los deja listos para revisar. No envía nada. */
export async function searchProspectsAction(_: FormResult | null, form: FormData): Promise<FormResult> {
  return run(async ({ business }) => {
    const input = searchInput.parse(Object.fromEntries(form))
    if (business.creditsBalance <= 0) return { ok: false, message: 'Tu negocio no tiene créditos. Actívalos en Créditos y plan.' }
    const token = process.env.INEGI_DENUE_TOKEN
    if (!token) return { ok: false, message: 'La búsqueda todavía no está activada. El equipo de BLITZR la encenderá pronto.' }

    const prospects = await searchDenue(input.query, String(input.state).padStart(2, '0'), input.municipality, token)
    // El mismo teléfono puede estar guardado como 52… o 521…
    const phones = prospects.flatMap((p) => [p.phone, `521${p.phone.slice(2)}`])
    const known = new Set(
      (await prisma.contact.findMany({ where: { businessId: business.id, phone: { in: phones } }, select: { phone: true } })).map((c) => c.phone.slice(-10))
    )
    const fresh = prospects.filter((p) => !known.has(p.phone.slice(-10))).slice(0, 100)
    if (fresh.length === 0) return { ok: false, message: 'No encontramos negocios nuevos con teléfono. Prueba con otra palabra o zona.' }

    const area = [input.municipality, STATES[input.state - 1]].filter(Boolean).join(', ')
    await prisma.campaign.create({
      data: {
        businessId: business.id, name: `${input.query} en ${area}`, targetNiche: input.query, targetAreas: [area], messageTemplate: input.message, dailyLimit: input.dailyLimit,
        contacts: {
          createMany: {
            data: fresh.map(({ phone, name, address, area: location }) => ({ businessId: business.id, phone, companyName: name, address, area: location, source: 'CAZADOR' as const })),
            skipDuplicates: true,
          },
        },
      },
    })
    return { ok: true, message: `Encontramos ${fresh.length} negocios. Revísalos antes de empezar.` }
  })
}

/** La IA lee el negocio y sus productos y propone a quién buscar y dónde. Cuesta 1 crédito. */
export async function generateHuntPlanAction(_: FormResult | null, _form: FormData): Promise<FormResult> {
  return run(async ({ business, user }) => {
    const offerings = await prisma.offering.findMany({
      where: { businessId: business.id, isActive: true },
      orderBy: { createdAt: 'desc' },
      take: 40,
      select: { name: true, type: true, description: true, price: true, details: true },
    })
    const items = offerings.map((o) => ({ ...o, price: o.price.toString() }))
    if (!hasEnoughContext(business, items)) {
      return { ok: false, message: 'Primero escribe en Configuración qué vende tu negocio, o carga productos en Catálogo. Sin eso la IA no sabe qué buscar.' }
    }
    const charge = { businessId: business.id, userId: user.id, cost: 1, description: 'Plan del Cazador' }
    if (!(await chargeCredits(prisma, charge))) return { ok: false, message: 'Tu negocio no tiene créditos. Actívalos en Créditos y plan.' }
    try {
      const plan = parseHuntPlan(await geminiPlanGenerator(buildHuntPrompt(business, items)))
      // jsonb_set cambia solo esta llave, sin pisar otros ajustes guardados al mismo tiempo.
      await prisma.$executeRaw`UPDATE "Business" SET settings = jsonb_set(CASE WHEN jsonb_typeof(settings) = 'object' THEN settings ELSE '{}'::jsonb END, '{cazador}', jsonb_build_object('plan', ${JSON.stringify(plan)}::jsonb)) WHERE id = ${business.id}`
      return { ok: true, message: 'Listo. Abajo está tu plan.' }
    } catch (error) {
      await refundCredits(prisma, charge)
      throw error
    }
  })
}

const campaignId = z.uuid()

export async function startCampaignAction(_: FormResult | null, form: FormData): Promise<FormResult> {
  return run(async ({ business, user }) => {
    if (form.get('accept') !== 'on') return { ok: false, message: 'Marca la casilla para empezar.' }
    const { count } = await prisma.campaign.updateMany({
      where: { id: campaignId.parse(form.get('id')), businessId: business.id, status: 'BORRADOR' },
      data: { status: 'ACTIVA', riskAcceptedAt: new Date(), riskAcceptedBy: user.id },
    })
    return count ? { ok: true, message: 'Campaña encendida.' } : { ok: false, message: 'Esta campaña ya había empezado.' }
  })
}

export async function toggleCampaignAction(_: FormResult | null, form: FormData): Promise<FormResult> {
  return run(async ({ business }) => {
    const where = { id: campaignId.parse(form.get('id')), businessId: business.id }
    const pause = form.get('status') === 'PAUSADA'
    await prisma.campaign.updateMany({
      where: { ...where, status: pause ? 'ACTIVA' : 'PAUSADA' },
      data: { status: pause ? 'PAUSADA' : 'ACTIVA' },
    })
    return { ok: true, message: pause ? 'En pausa.' : 'Encendida.' }
  })
}

/** Borra la búsqueda y los prospectos a los que todavía no se les ha escrito. */
export async function deleteDraftAction(_: FormResult | null, form: FormData): Promise<FormResult> {
  return run(async ({ business }) => {
    const id = campaignId.parse(form.get('id'))
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.campaign.updateMany({ where: { id, businessId: business.id, status: 'BORRADOR' }, data: { status: 'TERMINADA' } })
      if (count === 0) return
      await tx.contact.deleteMany({ where: { campaignId: id, businessId: business.id, stage: 'NUEVO', lastInboundAt: null, lastOutboundAt: null } })
      await tx.campaign.delete({ where: { id } })
    })
    return { ok: true, message: 'Búsqueda borrada.' }
  })
}
