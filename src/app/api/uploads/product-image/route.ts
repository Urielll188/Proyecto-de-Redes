import { NextResponse } from 'next/server'
import { BusinessAccessError, requireBusiness } from '@/lib/business/context'
import {
  ProductImageUploadError,
  uploadProductImage,
} from '@/lib/catalog/product-image-upload'

export async function POST(request: Request) {
  try {
    const ctx = await requireBusiness({ permission: 'catalog.edit' })

    const formData = await request.formData().catch(() => null)
    if (!formData) {
      return NextResponse.json(
        { ok: false, error: 'Envía la foto como formulario de archivo (multipart/form-data).' },
        { status: 400 }
      )
    }

    const rawFile = formData.get('file')
    if (!rawFile || !(rawFile instanceof Blob)) {
      return NextResponse.json(
        { ok: false, error: 'No se recibió ninguna foto para subir.' },
        { status: 400 }
      )
    }

    const buffer = Buffer.from(await rawFile.arrayBuffer())
    const uploaded = await uploadProductImage({
      businessId: ctx.business.id,
      buffer,
      declaredMimeType: rawFile.type || undefined,
    })

    return NextResponse.json(
      {
        ok: true,
        url: uploaded.url,
        path: uploaded.path,
        contentType: uploaded.contentType,
        size: uploaded.size,
      },
      { status: 201 }
    )
  } catch (err) {
    if (err instanceof BusinessAccessError || err instanceof ProductImageUploadError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status })
    }
    console.error('[POST /api/uploads/product-image]', err)
    return NextResponse.json(
      { ok: false, error: 'No se pudo subir la foto. Intenta de nuevo.' },
      { status: 500 }
    )
  }
}
