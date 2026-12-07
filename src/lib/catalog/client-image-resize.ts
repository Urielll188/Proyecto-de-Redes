'use client'

import imageCompression from 'browser-image-compression'

const ALLOWED_BROWSER_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const MAX_DIMENSION_PX = 1600
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024

/**
 * Reduce la imagen en el navegador a máximo 1600 px antes de mandarla al servidor,
 * asegurando formato JPEG/PNG/WebP y un tamaño por debajo de 5 MB.
 */
export async function prepareProductImageForUpload(file: File): Promise<File> {
  const targetType = ALLOWED_BROWSER_MIMES.has(file.type.toLowerCase())
    ? file.type.toLowerCase()
    : 'image/jpeg'

  try {
    const compressed = await imageCompression(file, {
      maxWidthOrHeight: MAX_DIMENSION_PX,
      maxSizeMB: 4.5,
      useWebWorker: true,
      fileType: targetType,
      initialQuality: 0.86,
    })

    const ext = targetType === 'image/png' ? 'png' : targetType === 'image/webp' ? 'webp' : 'jpg'
    const baseName = file.name.replace(/\.[^.]+$/, '') || 'foto'
    const normalized = new File([compressed], `${baseName}.${ext}`, { type: targetType })

    if (normalized.size > MAX_UPLOAD_BYTES) {
      throw new Error('La foto sigue pesando más de 5 MB. Prueba con otra imagen.')
    }
    return normalized
  } catch (err) {
    if (err instanceof Error && err.message.includes('5 MB')) {
      throw err
    }
    if (!ALLOWED_BROWSER_MIMES.has(file.type.toLowerCase())) {
      throw new Error('Solo se aceptan fotos en formato JPG, PNG o WebP.')
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      throw new Error('La foto supera el máximo de 5 MB.')
    }
    return file
  }
}

export interface UploadedProductImage {
  url: string
  path: string
}

export async function uploadProductImageFile(file: File): Promise<UploadedProductImage> {
  const prepared = await prepareProductImageForUpload(file)
  const formData = new FormData()
  formData.append('file', prepared)

  const res = await fetch('/api/uploads/product-image', {
    method: 'POST',
    body: formData,
  })
  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.ok || !data.url) {
    throw new Error(data?.error || 'No se pudo subir la foto.')
  }

  return { url: data.url as string, path: data.path as string }
}

/** Convierte un archivo ya reducido a base64 (sin prefijo data:) para enviarlo a Gemini visión. */
export async function fileToResizedBase64(file: File): Promise<{
  base64: string
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp'
}> {
  const prepared = await prepareProductImageForUpload(file)
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('No se pudo leer la foto seleccionada.'))
    reader.readAsDataURL(prepared)
  })
  const commaIndex = dataUrl.indexOf(',')
  const base64 = commaIndex >= 0 ? dataUrl.slice(commaIndex + 1) : dataUrl
  const mime =
    prepared.type === 'image/png' || prepared.type === 'image/webp'
      ? prepared.type
      : 'image/jpeg'
  return { base64, mimeType: mime }
}
