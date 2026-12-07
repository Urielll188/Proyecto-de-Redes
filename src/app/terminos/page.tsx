import type { Metadata } from 'next'
import { LegalPage } from '@/components/LegalPage'

export const metadata: Metadata = { title: 'Términos del servicio — BLITZR' }

export default function TerminosPage() {
  return (
    <LegalPage
      title="Términos del servicio"
      intro="Al crear una cuenta o usar BLITZR aceptas estas condiciones."
      sections={[
        {
          title: 'Tu cuenta',
          body: ['Eres responsable de lo que se haga desde tu cuenta y de las personas que invites a tu negocio. Los datos que registres deben ser verdaderos.'],
        },
        {
          title: 'Planes y créditos',
          body: [
            'Crear una cuenta y conocer el panel es gratis. Las funciones que usan inteligencia artificial o WhatsApp necesitan créditos, que se obtienen con un plan o una recarga. El precio se muestra antes de pagar.',
          ],
        },
        {
          title: 'Uso permitido',
          body: [
            'No puedes usar BLITZR para enviar mensajes masivos no deseados, engañar a otras personas, publicar contenido ilegal o violar las reglas de WhatsApp, Meta, TikTok o Google.',
            'Podemos suspender las cuentas que incumplan estas condiciones.',
          ],
        },
        {
          title: 'Contenido generado con IA',
          body: ['La inteligencia artificial puede equivocarse. Revisa los textos, precios e imágenes antes de publicarlos o enviarlos. Lo que generas para tu negocio puedes usarlo libremente.'],
        },
        {
          title: 'Servicios de terceros',
          body: ['WhatsApp, Instagram, Facebook, TikTok y Google son servicios independientes. Pueden cambiar, fallar o limitar tu número o tu cuenta, y eso no depende de BLITZR.'],
        },
        {
          title: 'Contacto',
          body: ['Si tienes dudas, escribe al correo de asistencia de BLITZR que aparece en la pantalla de Google al iniciar sesión.'],
        },
      ]}
    />
  )
}
