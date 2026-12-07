export const DEFAULT_SITE_URL = 'https://blitzr.topdiegoz.tech'

/**
 * Resuelve la URL base del sitio para `metadataBase`, `robots.txt` y `sitemap.xml`.
 * Si falta `NEXT_PUBLIC_SITE_URL` o no es una URL válida, usa el host de respaldo.
 */
export function getSiteUrl(raw: string | undefined = process.env.NEXT_PUBLIC_SITE_URL): URL {
  const candidate = raw?.trim()
  if (candidate) {
    try {
      const parsed = new URL(candidate)
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed
      }
    } catch {
      // Cae al respaldo si la variable está mal formada
    }
  }
  return new URL(DEFAULT_SITE_URL)
}

export function getSiteOrigin(raw: string | undefined = process.env.NEXT_PUBLIC_SITE_URL): string {
  return getSiteUrl(raw).origin
}
