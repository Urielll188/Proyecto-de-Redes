import { NextResponse } from 'next/server'
import { ZodError } from 'zod'
import { prisma } from '@/lib/prisma'
import { BusinessAccessError, requireBusiness } from '@/lib/business/context'
import {
  ProductAssistantError,
  saveAssistantOfferings,
} from '@/lib/product-assistant/product-assistant'

export async function POST(request: Request) {
  try {
    const ctx = await requireBusiness({ permission: 'catalog.edit' })
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { ok: false, error: 'Los datos enviados no son válidos.' },
        { status: 400 }
      )
    }

    const offerings = await saveAssistantOfferings(prisma, ctx.business.id, body)
    return NextResponse.json({ ok: true, offerings }, { status: 201 })
  } catch (err) {
    if (err instanceof BusinessAccessError || err instanceof ProductAssistantError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status })
    }
    if (err instanceof ZodError) {
      return NextResponse.json(
        { ok: false, error: err.issues[0]?.message || 'Confirma los precios y datos antes de guardar.' },
        { status: 400 }
      )
    }
    console.error('[POST /api/catalog/assistant/save]', err)
    return NextResponse.json(
      { ok: false, error: 'No se pudieron guardar los artículos.' },
      { status: 500 }
    )
  }
}
