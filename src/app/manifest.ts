import type { MetadataRoute } from 'next'

/** Hace que BLITZR se pueda instalar en el celular como una app (Android y iPhone). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'BLITZR',
    short_name: 'BLITZR',
    description: 'Vende más con IA: catálogo, WhatsApp, clientes y contenido para tu negocio.',
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#0c0b0a',
    theme_color: '#0c0b0a',
    lang: 'es-MX',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
