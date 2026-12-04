import { NextResponse } from 'next/server'
import { ZodError } from 'zod'
import { prisma } from '@/lib/prisma'
import { BusinessAccessError, requireBusiness } from '@/lib/business/context'
import { deleteOffering, serializeOffering, updateOffering } from '@/lib/catalog/offerings'

interface RouteContext {
  params: Promise<{ id: string }>
}

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const ctx = await requireBusiness({ permission: 'catalog.edit' })
    const { id } = await params
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ ok: false, error: 'Cuerpo inválido.' }, { status: 400 })
    }

    const updated = await updateOffering(prisma, ctx.business.id, id, body)
    if (!updated) {
      return NextResponse.json({ ok: false, error: 'Elemento no encontrado.' }, { status: 404 })
    }

    return NextResponse.json({ ok: true, offering: serializeOffering(updated) })
  } catch (err) {
    if (err instanceof BusinessAccessError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status })
    }
    if (err instanceof ZodError) {
      return NextResponse.json(
        { ok: false, error: err.issues[0]?.message || 'Datos inválidos.' },
        { status: 400 }
      )
    }
    console.error('[PATCH /api/catalog/[id]]', err)
    return NextResponse.json({ ok: false, error: 'No se pudo actualizar.' }, { status: 500 })
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  try {
    const ctx = await requireBusiness({ permission: 'catalog.edit' })
    const { id } = await params

    const deleted = await deleteOffering(prisma, ctx.business.id, id)
    if (!deleted) {
      return NextResponse.json({ ok: false, error: 'Elemento no encontrado.' }, { status: 404 })
    }

    return NextResponse.json({ ok: true })
  } catch (err) {
    if (err instanceof BusinessAccessError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status })
    }
    console.error('[DELETE /api/catalog/[id]]', err)
    return NextResponse.json({ ok: false, error: 'No se pudo eliminar.' }, { status: 500 })
  }
}
