import type { Metadata } from 'next'
import { LegalPage } from '@/components/LegalPage'

export const metadata: Metadata = { title: 'Política de privacidad — BLITZR' }

export default function PrivacidadPage() {
  return (
    <LegalPage
      title="Política de privacidad"
      intro="BLITZR ayuda a los negocios a crear contenido, atender clientes y vender. Aquí explicamos qué datos usamos y para qué."
      sections={[
        {
          title: 'Datos que recibimos de Google',
          body: [
            'Si entras con Google, recibimos tu nombre, tu correo y tu foto de perfil. Nunca recibimos tu contraseña ni tenemos acceso a tus correos, contactos o archivos.',
            'Usamos esos datos solo para crear tu cuenta, reconocerte al entrar y mostrar tu nombre en el panel. No los vendemos, no los usamos para publicidad ni para entrenar modelos de inteligencia artificial.',
          ],
        },
        {
          title: 'Datos de tu negocio',
          body: [
            'Guardamos lo que escribes o subes al panel: datos del negocio, productos, fotos, contenido generado, contactos y pedidos.',
            'Si conectas un número de WhatsApp, guardamos los mensajes que recibe y envía ese número para poder atender a tus clientes. Tú eres responsable de avisarles y de tener su permiso para escribirles.',
          ],
        },
        {
          title: 'Con quién se comparten',
          body: [
            'Para funcionar, BLITZR envía la información necesaria a otros servicios: Google Gemini, para generar textos y respuestas; Pollinations, para generar fondos de imagen; Meta y TikTok, solo si conectas tus cuentas para publicar; y Stripe, si pagas un plan o una recarga. No guardamos los datos de tu tarjeta.',
          ],
        },
        {
          title: 'Cookies',
          body: ['Usamos las cookies necesarias para mantener tu sesión abierta y recordar el negocio que estás usando.'],
        },
        {
          title: 'Tus derechos',
          body: [
            'Puedes pedir una copia de tus datos, corregirlos o eliminar tu cuenta y su información. También puedes quitar el acceso de BLITZR desde la configuración de tu cuenta de Google.',
            'Para hacerlo, escribe al correo de asistencia de BLITZR que aparece en la pantalla de Google al iniciar sesión.',
          ],
        },
      ]}
    />
  )
}
