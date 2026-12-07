import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

export const PRODUCT_IMAGE_BUCKET = 'product-images'
export const MAX_PRODUCT_IMAGE_BYTES = 5 * 1024 * 1024 // 5 MB
export const MAX_PRODUCT_IMAGE_DIMENSION = 1600
export const MAX_OFFERING_IMAGES = 10

export const ALLOWED_PRODUCT_IMAGE_MIMES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const

export type AllowedImageMime = (typeof ALLOWED_PRODUCT_IMAGE_MIMES)[number]

export class ProductImageUploadError extends Error {
  constructor(
    public readonly code:
      | 'EMPTY_FILE'
      | 'FILE_TOO_LARGE'
      | 'UNSUPPORTED_TYPE'
      | 'STORAGE_UNCONFIGURED'
      | 'UPLOAD_FAILED',
    message: string,
    public readonly status: number
  ) {
    super(message)
    this.name = 'ProductImageUploadError'
  }
}

/** Detecta el formato real de la imagen por sus bytes iniciales (evita archivos disfrazados). */
export function detectAllowedImageMime(buffer: Buffer): AllowedImageMime | null {
  if (buffer.length < 12) return null

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg'
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png'
  }

  // WEBP: "RIFF" .... "WEBP"
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp'
  }

  return null
}

export function extensionForImageMime(mime: AllowedImageMime): 'jpg' | 'png' | 'webp' {
  switch (mime) {
    case 'image/jpeg':
      return 'jpg'
    case 'image/png':
      return 'png'
    case 'image/webp':
      return 'webp'
  }
}

export function buildProductImagePath(
  businessId: string,
  mime: AllowedImageMime,
  id: string = randomUUID()
): string {
  const safeBusinessId = businessId.replace(/[^a-zA-Z0-9_-]/g, '')
  const ext = extensionForImageMime(mime)
  return `${safeBusinessId}/${id}.${ext}`
}

export interface StorageUploader {
  upload: (params: {
    bucket: string
    path: string
    buffer: Buffer
    contentType: AllowedImageMime
  }) => Promise<{ publicUrl: string; path: string }>
}

function createSupabaseServiceUploader(): StorageUploader {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !serviceRoleKey) {
    throw new ProductImageUploadError(
      'STORAGE_UNCONFIGURED',
      'Falta configurar SUPABASE_SERVICE_ROLE_KEY para subir fotos de productos.',
      503
    )
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  return {
    async upload({ bucket, path, buffer, contentType }) {
      const { data, error } = await admin.storage.from(bucket).upload(path, buffer, {
        contentType,
        cacheControl: '3600',
        upsert: false,
      })

      if (error || !data?.path) {
        throw new ProductImageUploadError(
          'UPLOAD_FAILED',
          error?.message || 'No se pudo guardar la foto en el almacenamiento.',
          502
        )
      }

      const {
        data: { publicUrl },
      } = admin.storage.from(bucket).getPublicUrl(data.path)

      return { publicUrl, path: data.path }
    },
  }
}

export interface UploadProductImageResult {
  url: string
  path: string
  contentType: AllowedImageMime
  size: number
}

export async function uploadProductImage(
  params: {
    businessId: string
    buffer: Buffer
    declaredMimeType?: string
  },
  deps?: { uploader?: StorageUploader; uuid?: string }
): Promise<UploadProductImageResult> {
  const { businessId, buffer, declaredMimeType } = params

  if (!buffer || buffer.length === 0) {
    throw new ProductImageUploadError('EMPTY_FILE', 'La foto está vacía.', 400)
  }

  if (buffer.length > MAX_PRODUCT_IMAGE_BYTES) {
    throw new ProductImageUploadError(
      'FILE_TOO_LARGE',
      'La foto supera el máximo de 5 MB.',
      413
    )
  }

  if (
    declaredMimeType &&
    !(ALLOWED_PRODUCT_IMAGE_MIMES as readonly string[]).includes(declaredMimeType.toLowerCase())
  ) {
    throw new ProductImageUploadError(
      'UNSUPPORTED_TYPE',
      'Solo se aceptan fotos en formato JPG, PNG o WebP.',
      415
    )
  }

  const detectedMime = detectAllowedImageMime(buffer)
  if (!detectedMime) {
    throw new ProductImageUploadError(
      'UNSUPPORTED_TYPE',
      'El archivo no es una imagen JPG, PNG o WebP válida.',
      415
    )
  }

  const path = buildProductImagePath(businessId, detectedMime, deps?.uuid)
  const uploader = deps?.uploader ?? createSupabaseServiceUploader()

  const uploaded = await uploader.upload({
    bucket: PRODUCT_IMAGE_BUCKET,
    path,
    buffer,
    contentType: detectedMime,
  })

  return {
    url: uploaded.publicUrl,
    path: uploaded.path,
    contentType: detectedMime,
    size: buffer.length,
  }
}
