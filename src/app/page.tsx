import type { Metadata } from 'next'
import type { CSSProperties } from 'react'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ArrowRight, Camera, ChartNoAxesColumn, MessageCircle, PenLine, Store, UsersRound } from 'lucide-react'
import { ReferralCapture } from '@/components/ReferralCapture'
import { createClient } from '@/utils/supabase/server'

export const metadata: Metadata = {
  title: { absolute: 'BLITZR — Tu negocio vende solo por WhatsApp y Facebook' },
  description:
    'Sube una foto de tus productos y BLITZR arma tu catálogo, contesta a tus clientes por WhatsApp con IA y te dice dónde publicar cada día. Hecho para negocios pequeños de México.',
  openGraph: {
    title: 'BLITZR — Tu negocio vende solo por WhatsApp y Facebook',
    description: 'Catálogo con foto, vendedora IA en WhatsApp y publicaciones listas para Facebook. Empieza gratis.',
    type: 'website',
    locale: 'es_MX',
  },
}

const STEPS = [
  {
    n: '1',
    title: 'Toma una foto',
    text: 'De uno o de un montón de productos. La IA los reconoce y te pregunta solo lo que falta: precio, estado y existencias.',
    color: '#eba463',
  },
  {
    n: '2',
    title: 'La vendedora IA contesta',
    text: 'Responde en tu WhatsApp con tus precios, entregas y formas de pago, a cualquier hora. Cuando el cliente está listo, te pasa el chat.',
    color: '#5eead4',
  },
  {
    n: '3',
    title: 'Publica donde están tus compradores',
    text: 'Cada día te dice en qué grupos de Facebook publicar y te deja la imagen y el texto listos para pegar.',
    color: '#b9a4ff',
  },
]

const FEATURES = [
  { icon: MessageCircle, title: 'Vendedora IA en WhatsApp', text: 'Contesta dudas, cotiza y aparta. Nunca inventa precios: solo ofrece lo de tu catálogo.', color: '#5eead4' },
  { icon: Camera, title: 'Catálogo con foto', text: 'Subes fotos desde el celular y la IA llena nombre, descripción y datos de cada producto.', color: '#eba463' },
  { icon: Store, title: 'Tienda en línea', text: 'Un enlace con tus productos y el botón “Pedir por WhatsApp”. También sale en Facebook e Instagram.', color: '#ff9ecf' },
  { icon: UsersRound, title: 'Grupos y Marketplace guiados', text: 'Te dice dónde y qué publicar cada día, con todo listo para copiar.', color: '#b9a4ff' },
  { icon: PenLine, title: 'Contenido en segundos', text: 'Eliges un producto y obtienes la imagen, la publicación, tu estado de WhatsApp y un guion de video.', color: '#d9f99d' },
  { icon: ChartNoAxesColumn, title: 'Pedidos, clientes y reportes', text: 'Quién te escribió, quién compró, cuánto vendiste y quién dejó de contestar.', color: '#ffd36b' },
]

const FAQ = [
  { q: '¿Necesito saber de tecnología?', a: 'No. Si usas WhatsApp y Facebook, puedes usar BLITZR. Todo se hace desde el celular.' },
  { q: '¿La IA va a decir cosas que no son?', a: 'Solo usa lo que tú le dices: tu catálogo, tus precios y tus políticas. Si no sabe algo, te pasa el chat.' },
  { q: '¿Cuánto cuesta?', a: 'Entrar es gratis. Pagas créditos solo por lo que hace la IA, como crear contenido o contestar a tus clientes.' },
  { q: '¿Puedo seguir contestando yo?', a: 'Sí. En cualquier conversación tomas el control y la IA se calla.' },
]

function Bubble({ from, children }: { from: 'cliente' | 'ia'; children: string }) {
  return (
    <div className={`flex ${from === 'cliente' ? 'justify-start' : 'justify-end'}`}>
      <p
        className={`max-w-[85%] rounded-[18px] px-3.5 py-2 text-[15px] leading-snug ${
          from === 'cliente' ? 'rounded-tl-[6px] bg-[#1f1b18] text-[#f6efe6]' : 'rounded-tr-[6px] bg-[#0f3d36] text-[#d8fff6]'
        }`}
      >
        {children}
      </p>
    </div>
  )
}

export default async function LandingPage() {
  // Quien ya inició sesión va directo a su panel.
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (user) redirect('/dashboard')

  return (
    <div className="min-h-dvh overflow-x-clip bg-[#080707] text-[#f6efe6]">
      <ReferralCapture />
      {/* Manchas de color */}
      <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -left-32 -top-24 size-[420px] rounded-full bg-[#eba463]/20 blur-[110px] [animation:bz-drift1_14s_ease-in-out_infinite_alternate]" />
        <div className="absolute -right-24 top-1/3 size-[380px] rounded-full bg-[#b9a4ff]/15 blur-[110px] [animation:bz-drift2_16s_ease-in-out_infinite_alternate]" />
      </div>

      <header className="relative mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-5">
        <span className="font-display text-2xl font-extrabold tracking-[-0.04em]">BLITZR</span>
        <Link href="/login" className="inline-flex min-h-11 items-center rounded-full border border-white/15 px-5 text-sm font-bold">
          Entrar
        </Link>
      </header>

      <main className="relative">
        {/* Portada */}
        <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-16 pt-6 lg:grid-cols-[1.1fr_.9fr] lg:pt-14">
          <div className="[animation:bz-up_.7s_cubic-bezier(.34,1.35,.5,1)_both]">
            <p className="inline-flex rounded-full border border-white/15 px-4 py-1.5 text-sm font-semibold text-[#eba463]">
              Para negocios pequeños de México
            </p>
            <h1 className="mt-5 font-display text-[clamp(40px,11vw,76px)] font-extrabold leading-[0.98] tracking-[-0.045em]">
              Tu negocio vende solo por <span className="text-[#5eead4]">WhatsApp</span> y{' '}
              <span className="text-[#b9a4ff]">Facebook</span>.
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-[#cfc4b8]">
              Sube una foto de tus productos. BLITZR arma tu catálogo, contesta a tus clientes con IA y te dice dónde publicar cada día.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                href="/login"
                className="bz-press inline-flex min-h-14 items-center justify-center gap-2 rounded-full bg-[#f6efe6] px-8 text-base font-extrabold text-[#0c0b0a]"
              >
                Empezar gratis <ArrowRight className="size-5" aria-hidden />
              </Link>
              <a href="#como" className="inline-flex min-h-14 items-center justify-center rounded-full border border-white/15 px-8 text-base font-bold">
                Ver cómo funciona
              </a>
            </div>
            <p className="mt-4 text-sm text-[#a99d90]">Entras con tu cuenta de Google. Sin tarjeta.</p>
          </div>

          {/* Celular con una conversación */}
          <div className="mx-auto w-full max-w-[340px] [animation:bz-float_6s_ease-in-out_infinite]">
            <div className="rounded-[44px] border border-white/15 bg-[#0e0c0b] p-3 shadow-[0_40px_120px_-30px_rgba(235,164,99,.45)]">
              <div className="rounded-[34px] bg-[#12100e] p-4">
                <div className="flex items-center gap-3 border-b border-white/10 pb-3">
                  <span className="grid size-10 place-items-center rounded-full bg-[#eba463] font-display font-extrabold text-[#0c0b0a]">R</span>
                  <span>
                    <span className="block text-sm font-bold">Remate de libros</span>
                    <span className="block text-xs text-[#5eead4]">Vendedora IA · en línea</span>
                  </span>
                </div>
                <div className="space-y-2.5 pt-4">
                  <Bubble from="cliente">Hola, ¿tienes El principito?</Bubble>
                  <Bubble from="ia">¡Hola! Sí, edición de bolsillo en muy buen estado, a $90. ¿Te lo aparto?</Bubble>
                  <Bubble from="cliente">Sí, ¿dónde entregas?</Bubble>
                  <Bubble from="ia">En Línea 4 o Línea B del metro, de lunes a sábado. ¿Qué día te queda mejor?</Bubble>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Cómo funciona */}
        <section id="como" className="mx-auto max-w-6xl scroll-mt-6 px-5 py-14">
          <h2 className="font-display text-[clamp(30px,7vw,48px)] font-extrabold leading-tight tracking-[-0.035em]">Así de fácil</h2>
          <ol className="mt-8 grid gap-4 md:grid-cols-3">
            {STEPS.map((s) => (
              <li key={s.n} className="rounded-[28px] border border-white/10 bg-[#141110]/90 p-6">
                <span
                  className="grid size-12 place-items-center rounded-full font-display text-xl font-extrabold text-[#0c0b0a]"
                  style={{ background: s.color }}
                >
                  {s.n}
                </span>
                <h3 className="mt-4 font-display text-xl font-extrabold">{s.title}</h3>
                <p className="mt-2 text-base leading-relaxed text-[#cfc4b8]">{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Lo que incluye */}
        <section className="mx-auto max-w-6xl px-5 py-14">
          <h2 className="font-display text-[clamp(30px,7vw,48px)] font-extrabold leading-tight tracking-[-0.035em]">Todo en tu celular</h2>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <li key={f.title} className="rounded-[28px] border border-white/10 bg-[#141110]/90 p-6">
                <span
                  className="grid size-12 place-items-center rounded-[16px]"
                  style={{ background: `color-mix(in srgb, ${f.color} 18%, transparent)`, color: f.color } as CSSProperties}
                >
                  <f.icon className="size-6" aria-hidden />
                </span>
                <h3 className="mt-4 font-display text-lg font-extrabold">{f.title}</h3>
                <p className="mt-1.5 text-base leading-relaxed text-[#cfc4b8]">{f.text}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* Preguntas */}
        <section className="mx-auto max-w-3xl px-5 py-14">
          <h2 className="font-display text-[clamp(30px,7vw,48px)] font-extrabold leading-tight tracking-[-0.035em]">Preguntas</h2>
          <div className="mt-6 space-y-3">
            {FAQ.map((f) => (
              <details key={f.q} className="rounded-[22px] border border-white/10 bg-[#141110]/90 px-5 py-4">
                <summary className="cursor-pointer text-base font-bold">{f.q}</summary>
                <p className="mt-2 text-base leading-relaxed text-[#cfc4b8]">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* Cierre */}
        <section className="mx-auto max-w-6xl px-5 pb-20 pt-6">
          <div className="rounded-[36px] bg-[#eba463] px-6 py-12 text-center text-[#0c0b0a] sm:px-12">
            <h2 className="font-display text-[clamp(30px,7vw,52px)] font-extrabold leading-tight tracking-[-0.04em]">Empieza hoy, gratis</h2>
            <p className="mx-auto mt-3 max-w-xl text-lg">En 5 minutos tienes tu catálogo y tu vendedora IA lista.</p>
            <Link
              href="/login"
              className="bz-press mt-7 inline-flex min-h-14 items-center justify-center gap-2 rounded-full bg-[#0c0b0a] px-8 text-base font-extrabold text-[#f6efe6]"
            >
              Crear mi cuenta <ArrowRight className="size-5" aria-hidden />
            </Link>
          </div>
        </section>
      </main>

      <footer className="relative mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 border-t border-white/10 px-5 py-8 text-sm text-[#a99d90]">
        <span>© {new Date().getFullYear()} BLITZR</span>
        <span className="flex gap-5">
          <Link href="/privacidad">Privacidad</Link>
          <Link href="/terminos">Términos</Link>
        </span>
      </footer>
    </div>
  )
}
