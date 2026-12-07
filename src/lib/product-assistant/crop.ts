import sharp from 'sharp'

/** Recuadro de Gemini: [ymin, xmin, ymax, xmax] en escala 0–1000. */
export type Box2d = [number, number, number, number]

export function parseBox(raw: unknown): Box2d | null {
  if (!Array.isArray(raw) || raw.length !== 4) return null
  const n = raw.map(Number)
  if (n.some((v) => !Number.isFinite(v))) return null
  const [y0, x0, y1, x1] = n.map((v) => Math.min(1000, Math.max(0, v)))
  // Recuadros diminutos o que cubren casi toda la foto no sirven para recortar.
  if (y1 - y0 < 40 || x1 - x0 < 40) return null
  if ((y1 - y0) * (x1 - x0) > 900 * 900) return null
  return [y0, x0, y1, x1]
}

/** Recorta un artículo de la foto con un margen de 4 %, en JPEG de máximo 1200 px. */
export async function cropToJpeg(image: Buffer, box: Box2d): Promise<Buffer> {
  const base = sharp(image).rotate()
  const { width = 0, height = 0 } = await base.metadata()
  if (!width || !height) throw new Error('Foto sin tamaño')
  const [y0, x0, y1, x1] = box
  const padY = (y1 - y0) * 0.04
  const padX = (x1 - x0) * 0.04
  const top = Math.max(0, Math.floor(((y0 - padY) / 1000) * height))
  const left = Math.max(0, Math.floor(((x0 - padX) / 1000) * width))
  const bottom = Math.min(height, Math.ceil(((y1 + padY) / 1000) * height))
  const right = Math.min(width, Math.ceil(((x1 + padX) / 1000) * width))
  return sharp(image)
    .rotate()
    .extract({ left, top, width: Math.max(1, right - left), height: Math.max(1, bottom - top) })
    .resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 85 })
    .toBuffer()
}
