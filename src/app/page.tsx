import Link from 'next/link'
import {
  ArrowRight,
  Bot,
  Camera,
  Check,
  Layers,
  MessageSquare,
  Share2,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react'
import { CREDIT_PACKS, SUBSCRIPTION_PLANS } from '@/lib/billing/plans'

const FEATURES = [
  {
    icon: Sparkles,
    title: 'Director Creativo CMO con IA',
    description:
      'Convierte una idea o foto en una campaña completa en 3 fases: guion viral para Reels/TikTok, copy de feed y respuestas de cierre por WhatsApp.',
    accent: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/20',
  },
  {
    icon: Camera,
    title: 'Estudio Fotográfico y Banners',
    description:
      'Recorta fondos, genera escenas comerciales realistas y hornea banners con precio y llamado a la acción sin depender de diseñadores.',
    accent: 'text-blue-400 bg-blue-500/10 border-blue-500/20',
  },
  {
    icon: Share2,
    title: 'Publicación Multicanal Real',
    description:
      'Conecta Instagram, Facebook y TikTok vía OAuth cifrado (AES-256) y publica Reels, videos e imágenes directamente desde tu Bóveda.',
    accent: 'text-purple-400 bg-purple-500/10 border-purple-500/20',
  },
  {
    icon: MessageSquare,
    title: 'Puente Bidireccional WhatsApp',
    description:
      'Envía una foto desde tu WhatsApp, recibe la pieza editada + copys y confirma con un código antes de publicar en tus redes.',
    accent: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
  },
  {
    icon: Layers,
    title: 'Modular para Cualquier Giro',
    description:
      'Productos, servicios o mixto: elige tu giro y activa solo los módulos que necesitas (Pedidos y Entregas, Agenda, Administración y equipo por roles).',
    accent: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
  },
  {
    icon: Bot,
    title: 'Vendedora IA, Cazador y Seguimiento',
    description:
      'Prospecta clientes con límites seguros, atiende WhatsApp 24/7 con tu catálogo real y recupera interesados con reglas automáticas.',
    accent: 'text-pink-400 bg-pink-500/10 border-pink-500/20',
  },
]

const STEPS = [
  {
    step: '01',
    title: 'Configura tu negocio en 60 segundos',
    description:
      'Define tu marca, producto estrella, precio, tono de voz y conecta tus cuentas de Instagram, Facebook o TikTok.',
  },
  {
    step: '02',
    title: 'Genera piezas listas para vender',
    description:
      'Sube una foto real desde el panel o por WhatsApp. BLITZR produce tu banner, guion corto, copy comercial y respuestas de cierre.',
  },
  {
    step: '03',
    title: 'Aprueba y publica en todos tus canales',
    description:
      'Revisa la vista previa, guarda todo en tu Bóveda y publica en un clic (o confirmando por WhatsApp) sin perder consistencia.',
  },
]

const FAQS = [
  {
    q: '¿Sirve para cualquier tipo de negocio?',
    a: 'Sí. BLITZR IA está diseñado como plataforma multi-negocio: funciona igual para comercio local, manufactura, clínicas, restaurantes, e-commerce o agencias de marketing.',
  },
  {
    q: '¿Publica sin mi permiso en mis redes?',
    a: 'Nunca. Tú revisas cada pieza desde el dashboard o mediante vista previa con código de confirmación antes de disparar cualquier publicación.',
  },
  {
    q: '¿Cómo funcionan los créditos?',
    a: 'Empiezas con 10 créditos gratis al crear tu cuenta. Puedes suscribirte a un plan mensual con créditos recurrentes o comprar recargas únicas cuando tengas campañas fuertes.',
  },
  {
    q: '¿Puedo cancelar o cambiar de plan en cualquier momento?',
    a: 'Sí. Desde Facturación abres el portal seguro de Stripe para cambiar de plan, actualizar tarjeta, descargar recibos o cancelar con un clic.',
  },
]

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#050507] text-zinc-100 selection:bg-cyan-500/30 selection:text-white">
      {/* Glow ambiental */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/2 -translate-x-1/2 h-[460px] w-[780px] rounded-full bg-gradient-to-r from-cyan-500/15 via-blue-600/15 to-purple-600/15 blur-3xl" />
      </div>

      {/* Navbar */}
      <header className="sticky top-0 z-40 border-b border-zinc-900/90 bg-[#050507]/80 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-gradient-to-tr from-cyan-400 to-blue-500 shadow-[0_0_12px_rgba(34,211,238,0.8)]" />
            <span className="text-xl font-black tracking-wider text-white">
              BLITZR <span className="text-cyan-400">IA</span>
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-8 text-sm text-zinc-400">
            <a href="#funciones" className="hover:text-white transition-colors">
              Funciones
            </a>
            <a href="#como-funciona" className="hover:text-white transition-colors">
              Cómo funciona
            </a>
            <a href="#precios" className="hover:text-white transition-colors">
              Precios
            </a>
            <a href="#faq" className="hover:text-white transition-colors">
              Preguntas
            </a>
          </nav>

          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="text-sm font-medium text-zinc-300 hover:text-white px-3 py-2 transition-colors"
            >
              Iniciar sesión
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-2 text-sm font-bold text-white hover:from-cyan-400 hover:to-blue-500 transition-all shadow-lg shadow-cyan-500/20"
            >
              Probar gratis
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </header>

      <main className="relative z-10">
        {/* Hero */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-20 pb-20 lg:pt-28 lg:pb-24">
          <div className="max-w-4xl mx-auto text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-950/30 px-4 py-1.5 text-xs font-semibold text-cyan-300 mb-6">
              <Zap className="w-3.5 h-3.5" />
              Estudio Creativo IA + Publicación Multicanal + WhatsApp
            </div>

            <h1 className="text-4xl sm:text-6xl font-black tracking-tight text-white leading-[1.08]">
              Crea, edita y publica contenido que vende en{' '}
              <span className="bg-gradient-to-r from-cyan-400 via-blue-400 to-purple-400 bg-clip-text text-transparent">
                minutos, no semanas
              </span>
            </h1>

            <p className="mt-6 text-lg sm:text-xl text-zinc-400 max-w-2xl mx-auto leading-relaxed">
              BLITZR IA convierte fotos reales de tu negocio en banners de estudio, guiones para Reels y TikTok, y kits de cierre por WhatsApp — listos para publicar en Instagram, Facebook y TikTok desde un solo lugar.
            </p>

            <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link
                href="/login"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-600 px-7 py-4 text-base font-bold text-white hover:from-cyan-400 hover:to-blue-500 transition-all shadow-xl shadow-cyan-500/25"
              >
                Empezar con 10 créditos gratis
                <ArrowRight className="w-5 h-5" />
              </Link>
              <a
                href="#precios"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/70 px-7 py-4 text-base font-semibold text-zinc-200 hover:border-zinc-700 hover:bg-zinc-900 transition-colors"
              >
                Ver planes y créditos
              </a>
            </div>

            <div className="mt-10 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-xs text-zinc-500">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                Sin tarjeta para probar
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                OAuth oficial Meta &amp; TikTok
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                Pagos seguros con Stripe
              </span>
            </div>
          </div>

          {/* Tarjeta visual resumen del flujo */}
          <div className="mt-16 rounded-3xl border border-zinc-800/90 bg-zinc-900/40 p-6 sm:p-8 backdrop-blur-sm">
            <div className="grid gap-6 md:grid-cols-3">
              <div className="rounded-2xl border border-zinc-800 bg-[#09090d] p-5">
                <p className="text-[11px] font-bold uppercase tracking-widest text-cyan-400">
                  Entrada
                </p>
                <h3 className="mt-2 text-base font-bold text-white">
                  1 foto o idea de producto
                </h3>
                <p className="mt-1.5 text-sm text-zinc-400">
                  Desde el navegador o enviándola directo a tu bot de WhatsApp.
                </p>
              </div>
              <div className="rounded-2xl border border-cyan-500/30 bg-gradient-to-br from-cyan-950/30 to-[#09090d] p-5">
                <p className="text-[11px] font-bold uppercase tracking-widest text-purple-400">
                  Motor BLITZR IA
                </p>
                <h3 className="mt-2 text-base font-bold text-white">
                  Banner + Guion + Kit WhatsApp
                </h3>
                <p className="mt-1.5 text-sm text-zinc-400">
                  Escena de estudio, copy persuasivo, manejo de objeciones y precio listo.
                </p>
              </div>
              <div className="rounded-2xl border border-zinc-800 bg-[#09090d] p-5">
                <p className="text-[11px] font-bold uppercase tracking-widest text-emerald-400">
                  Distribución
                </p>
                <h3 className="mt-2 text-base font-bold text-white">
                  IG, Facebook, TikTok y Estados
                </h3>
                <p className="mt-1.5 text-sm text-zinc-400">
                  Todo guardado en tu Bóveda y publicado solo cuando tú confirmas.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Funciones */}
        <section
          id="funciones"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 border-t border-zinc-900"
        >
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-cyan-400">
              Todo en una plataforma
            </p>
            <h2 className="mt-2 text-3xl sm:text-4xl font-black text-white">
              De la foto del producto a la venta cerrada
            </h2>
            <p className="mt-3 text-zinc-400">
              Diseñado para negocios que quieren resultados diarios sin armar un rompecabezas de cinco suscripciones distintas.
            </p>
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((item) => {
              const Icon = item.icon
              return (
                <div
                  key={item.title}
                  className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-6 hover:border-zinc-700 transition-colors"
                >
                  <div
                    className={`w-11 h-11 rounded-xl border flex items-center justify-center ${item.accent}`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="mt-5 text-lg font-bold text-white">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm text-zinc-400 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              )
            })}
          </div>
        </section>

        {/* Cómo funciona */}
        <section
          id="como-funciona"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 border-t border-zinc-900"
        >
          <div className="text-center max-w-2xl mx-auto">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-cyan-400">
              Flujo de trabajo
            </p>
            <h2 className="mt-2 text-3xl sm:text-4xl font-black text-white">
              Operando en 3 pasos simples
            </h2>
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {STEPS.map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-zinc-800/80 bg-zinc-900/35 p-6"
              >
                <span className="text-3xl font-black text-cyan-500/80">
                  {item.step}
                </span>
                <h3 className="mt-4 text-lg font-bold text-white">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm text-zinc-400 leading-relaxed">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Precios */}
        <section
          id="precios"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 border-t border-zinc-900"
        >
          <div className="text-center max-w-2xl mx-auto">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-cyan-400">
              Precios transparentes
            </p>
            <h2 className="mt-2 text-3xl sm:text-4xl font-black text-white">
              Empieza gratis y escala cuando vendas más
            </h2>
            <p className="mt-3 text-zinc-400">
              Suscripciones flexibles o recargas puntuales de créditos procesadas de forma segura con Stripe.
            </p>
          </div>

          <div className="mt-12 grid gap-6 lg:grid-cols-3">
            {SUBSCRIPTION_PLANS.map((plan) => (
              <div
                key={plan.id}
                className={`rounded-3xl p-7 flex flex-col justify-between border ${
                  plan.highlighted
                    ? 'border-cyan-500/60 bg-gradient-to-b from-cyan-950/35 via-zinc-900/80 to-zinc-900/50 shadow-[0_0_40px_rgba(6,182,212,0.14)]'
                    : 'border-zinc-800/90 bg-zinc-900/45'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xl font-bold text-white">{plan.name}</h3>
                    {plan.badge && (
                      <span className="px-3 py-1 rounded-full text-xs font-semibold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                        {plan.badge}
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-sm text-zinc-400">{plan.tagline}</p>

                  <div className="mt-6 flex items-baseline gap-1.5">
                    <span className="text-5xl font-black text-white">
                      ${plan.monthlyPriceUsd}
                    </span>
                    <span className="text-sm text-zinc-400">USD / mes</span>
                  </div>
                  <p className="mt-1 text-xs font-semibold text-cyan-400">
                    {plan.monthlyCredits} créditos IA incluidos
                  </p>

                  <ul className="mt-6 space-y-3">
                    {plan.features.map((feat) => (
                      <li
                        key={feat}
                        className="flex items-start gap-2.5 text-sm text-zinc-300"
                      >
                        <Check className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  href={plan.monthlyPriceUsd === 0 ? '/login' : '/dashboard/billing'}
                  className={`mt-8 w-full inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-sm font-bold transition-all ${
                    plan.highlighted
                      ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white hover:from-cyan-400 hover:to-blue-500 shadow-lg shadow-cyan-500/20'
                      : 'bg-white text-zinc-950 hover:bg-zinc-200'
                  }`}
                >
                  {plan.ctaLabel}
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            ))}
          </div>

          {/* Banda de paquetes puntuales */}
          <div className="mt-10 rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-6">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-white">
                  ¿Prefieres pagar solo cuando lo usas?
                </h3>
                <p className="text-sm text-zinc-400">
                  Recarga paquetes únicos desde ${CREDIT_PACKS[0].priceUsd} USD sin suscripción mensual.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {CREDIT_PACKS.map((pack) => (
                  <Link
                    key={pack.id}
                    href="/dashboard/billing"
                    className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-950/70 px-4 py-2 text-xs font-semibold text-zinc-200 hover:border-cyan-500/50 hover:text-white transition-colors"
                  >
                    <span>+{pack.credits} crds</span>
                    <span className="text-cyan-400">${pack.priceUsd} USD</span>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section
          id="faq"
          className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-20 border-t border-zinc-900"
        >
          <h2 className="text-3xl font-black text-white text-center">
            Preguntas frecuentes
          </h2>
          <div className="mt-10 grid gap-4 md:grid-cols-2">
            {FAQS.map((item) => (
              <div
                key={item.q}
                className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-5"
              >
                <h3 className="font-bold text-white text-sm">{item.q}</h3>
                <p className="mt-2 text-sm text-zinc-400 leading-relaxed">
                  {item.a}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* CTA Final */}
        <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pb-24">
          <div className="rounded-3xl border border-cyan-500/30 bg-gradient-to-r from-cyan-950/50 via-blue-950/40 to-purple-950/40 p-8 sm:p-12 text-center">
            <h2 className="text-3xl sm:text-4xl font-black text-white">
              Enciende tu alcance hoy mismo
            </h2>
            <p className="mt-3 text-zinc-300 max-w-xl mx-auto">
              Crea tu cuenta gratis en segundos y genera tu primera campaña completa con foto de estudio, copy y guion viral.
            </p>
            <div className="mt-8">
              <Link
                href="/login"
                className="inline-flex items-center gap-2 rounded-2xl bg-white px-8 py-4 text-base font-bold text-zinc-950 hover:bg-zinc-200 transition-colors"
              >
                Crear cuenta gratis
                <ArrowRight className="w-5 h-5" />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-zinc-900 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
          <span className="font-bold text-zinc-300">
            BLITZR <span className="text-cyan-400">IA</span>
          </span>
          <span>Automatización creativa y distribución multicanal para negocios.</span>
        </div>
      </footer>
    </div>
  )
}
