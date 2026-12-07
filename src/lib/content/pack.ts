import { z } from 'zod'

/** Formatos del paquete de contenido: los usan la pantalla, el servidor y la imagen. Sin dependencias del servidor. */

const clip = (max: number) =>
  z
    .string()
    .default('')
    .transform((v) => v.trim().slice(0, max))

/** Texto que va encima de la imagen. */
export const bannerTextSchema = z.object({
  headline: clip(48),
  subline: clip(80),
  badge: clip(26),
  offeringIds: z.array(z.string()).max(4).default([]),
})
export type BannerText = z.infer<typeof bannerTextSchema>

const sceneSchema = z.object({ shot: clip(300), onScreen: clip(120), voice: clip(300) })

export const contentPackSchema = z.object({
  title: z.string().trim().min(1).transform((v) => v.slice(0, 80)),
  post: z.string().trim().min(1).transform((v) => v.slice(0, 2200)),
  hashtags: z
    .array(z.string())
    .default([])
    .transform((list) =>
      list
        .map((h) => `#${String(h).trim().replace(/^#+/, '').split(/\s+/)[0]}`)
        .filter((h) => h.length > 1)
        .slice(0, 12)
    ),
  status: clip(700),
  groupPost: clip(1500),
  video: z.object({
    hook: clip(200),
    scenes: z.array(sceneSchema).max(8).default([]),
    caption: clip(600),
  }),
  banner: bannerTextSchema.omit({ offeringIds: true }),
})
export type ContentPack = z.infer<typeof contentPackSchema>

/** Lee el texto de la imagen guardado con el paquete (ContentVault.visualPrompt). */
export function readBannerText(visualPrompt: string | null): BannerText | null {
  if (!visualPrompt) return null
  try {
    const j = JSON.parse(visualPrompt)
    if (j?.kind !== 'blitzr-pack-v1') return null
    const parsed = bannerTextSchema.safeParse(j.banner)
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

export type ImageFormat = 'feed' | 'historia'
export const IMAGE_SIZES: Record<ImageFormat, { width: number; height: number; label: string }> = {
  feed: { width: 1080, height: 1350, label: 'Publicación' },
  historia: { width: 1080, height: 1920, label: 'Historia o estado' },
}
