import { NextResponse } from 'next/server'
import { ZodError } from 'zod'
import { prisma } from '@/lib/prisma'
import { BusinessAccessError, requireBusiness } from '@/lib/business/context'
import { createOffering, listOfferings, serializeOffering } from '@/lib/catalog/offerings'

export async function GET() {
  try {
    const ctx = await requireBusiness()
    const items = await listOfferings(prisma, ctx.business.id)
    return NextResponse.json({
      ok: true,
      offerings: items.map(serializeOffering),
    })
  } catch (err) {
    if (err instanceof BusinessAccessError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status })
    }
    console.error('[GET /api/catalog]', err)
    return NextResponse.json({ ok: false, error: 'Error al consultar el catálogo.' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireBusiness({ permission: 'catalog.edit' })
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ ok: false, error: 'Cuerpo inválido.' }, { status: 400 })
    }

    const created = await createOffering(prisma, ctx.business.id, body)
    return NextResponse.json({ ok: true, offering: serializeOffering(created) }, { status: 201 })
  } catch (err) {
    if (err instanceof BusinessAccessError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status })
    }
    if (err instanceof ZodError) {
      return NextResponse.json(
        { ok: false, error: err.issues[0]?.message || 'Revisa los datos del elemento.' },
        { status: 400 }
      )
    }
    console.error('[POST /api/catalog]', err)
    return NextResponse.json({ ok: false, error: 'No se pudo crear el elemento.' }, { status: 500 })
  }
}
