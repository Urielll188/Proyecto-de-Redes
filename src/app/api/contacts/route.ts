import { NextResponse } from 'next/server'
import { Prisma, type ContactSource, type ContactStage } from '@prisma/client'
import { ZodError } from 'zod'
import { prisma } from '@/lib/prisma'
import { BusinessAccessError, requireBusiness } from '@/lib/business/context'
import { CONTACT_STAGES, createContact, listContacts } from '@/lib/crm/contacts'

const VALID_SOURCES: ContactSource[] = ['CAZADOR', 'ENTRANTE', 'MANUAL']

export async function GET(request: Request) {
  try {
    const ctx = await requireBusiness({ permission: 'contacts.view' })
    const { searchParams } = new URL(request.url)

    const rawStage = searchParams.get('stage')
    const rawSource = searchParams.get('source')
    const rawOptedOut = searchParams.get('optedOut')
    const search = searchParams.get('search') || undefined

    const stage =
      rawStage && CONTACT_STAGES.includes(rawStage as ContactStage)
        ? (rawStage as ContactStage)
        : undefined
    const source =
      rawSource && VALID_SOURCES.includes(rawSource as ContactSource)
        ? (rawSource as ContactSource)
        : undefined
    const optedOut =
      rawOptedOut === 'true' ? true : rawOptedOut === 'false' ? false : undefined

    const contacts = await listContacts(prisma, ctx.business.id, {
      stage,
      source,
      optedOut,
      search,
    })

    return NextResponse.json({ ok: true, contacts })
  } catch (err) {
    if (err instanceof BusinessAccessError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status })
    }
    console.error('[GET /api/contacts]', err)
    return NextResponse.json({ ok: false, error: 'Error al listar contactos.' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireBusiness({ permission: 'contacts.edit' })
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ ok: false, error: 'Cuerpo inválido.' }, { status: 400 })
    }

    const contact = await createContact(prisma, ctx.business.id, body)
    return NextResponse.json({ ok: true, contact }, { status: 201 })
  } catch (err) {
    if (err instanceof BusinessAccessError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status })
    }
    if (err instanceof ZodError) {
      return NextResponse.json(
        { ok: false, error: err.issues[0]?.message || 'Revisa los datos del contacto.' },
        { status: 400 }
      )
    }
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return NextResponse.json(
        { ok: false, error: 'Ya existe un contacto con ese teléfono en este negocio.' },
        { status: 409 }
      )
    }
    console.error('[POST /api/contacts]', err)
    return NextResponse.json({ ok: false, error: 'No se pudo crear el contacto.' }, { status: 500 })
  }
}
