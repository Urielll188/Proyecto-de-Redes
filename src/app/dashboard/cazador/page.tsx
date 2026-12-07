import type { CSSProperties, ReactNode } from 'react'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { deleteDraftAction, generateHuntPlanAction, searchProspectsAction, startCampaignAction, toggleCampaignAction } from '@/app/actions/hunter'
import { ActionForm } from '@/components/admin/ActionForm'
import { CopyButton } from '@/components/dashboard/CopyButton'
import { getBusinessContext } from '@/lib/business/context'
import { can } from '@/lib/business/permissions'
import { STATES } from '@/lib/hunter/denue'
import { readHuntPlan, type HuntPlan } from '@/lib/hunter/plan'
import { MAX_DAILY, OPT_OUT_LINE } from '@/lib/hunter/run'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

const STATUS = {
  BORRADOR: { label: 'Por revisar', color: '#ffd36b' },
  ACTIVA: { label: 'Escribiendo', color: '#5eead4' },
  PAUSADA: { label: 'En pausa', color: '#b9a4ff' },
  TERMINADA: { label: 'Terminada', color: '#eba463' },
} as const

const BUYER = {
  personas: 'Le vendes a personas',
  negocios: 'Le vendes a negocios',
  ambos: 'Le vendes a personas y a negocios',
} as const

const INPUT_CLASS =
  'min-h-11 w-full rounded-[16px] border border-line bg-raised px-3.5 py-2 text-base text-foreground placeholder:text-muted focus:border-accent focus:outline-none sm:text-sm'

const searchHref = (q: string, m?: string) => `/dashboard/cazador?${new URLSearchParams(m ? { q, m } : { q })}#nueva`

function PlanCard({ plan }: { plan: HuntPlan | null }) {
  const toPeople = plan?.buyer === 'personas'
  return (
    <section className="rounded-[28px] border border-line bg-surface/90 p-[18px] sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-extrabold text-foreground">Tu plan de cacería</h2>
          <p className="mt-1 text-sm text-muted">
            La IA lee tu negocio y tus productos y te dice a quién buscar y dónde. Cuesta 1 crédito.
          </p>
        </div>
        <ActionForm
          action={generateHuntPlanAction}
          submit={plan ? 'Rehacer plan' : 'Crear mi plan con IA'}
          variant={plan ? 'secondary' : 'primary'}
        >
          <span className="sr-only">Plan</span>
        </ActionForm>
      </div>

      {plan && (
        <div className="mt-5 space-y-6">
          <div>
            <span
              className="bz-tint inline-flex rounded-full px-3.5 py-1 text-xs font-bold"
              style={{ '--c': '#5eead4' } as CSSProperties}
            >
              {BUYER[plan.buyer]}
            </span>
            <p className="mt-2.5 text-sm leading-relaxed text-foreground sm:text-base">{plan.summary}</p>
          </div>

          {plan.missing.length > 0 && (
            <div
              className="bz-tint rounded-[22px] p-4"
              style={{ '--c': '#ffd36b' } as CSSProperties}
            >
              <h3 className="font-display text-sm font-extrabold">Para vender mejor, te falta:</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
                {plan.missing.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            </div>
          )}

          {plan.facebookGroups.length > 0 && (
            <section>
              <h3 className="font-display text-base font-extrabold text-foreground">
                Grupos de Facebook donde están tus compradores
              </h3>
              <p className="mt-1 text-sm text-muted">
                Únete con tu perfil personal y publica ahí. Toca uno para buscarlo.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {plan.facebookGroups.map((g) => (
                  <a
                    key={g}
                    href={`https://www.facebook.com/search/groups/?q=${encodeURIComponent(g)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="bz-press inline-flex min-h-11 items-center rounded-full border border-line bg-raised px-4 text-sm font-semibold text-foreground hover:border-accent"
                  >
                    {g} ↗
                  </a>
                ))}
              </div>
            </section>
          )}

          {plan.postIdeas.length > 0 && (
            <section>
              <h3 className="font-display text-base font-extrabold text-foreground">
                Publicaciones listas para Marketplace, grupos o estados
              </h3>
              <ul className="mt-3 space-y-3">
                {plan.postIdeas.map((t) => (
                  <li
                    key={t}
                    className="rounded-[22px] border border-line bg-raised p-4 text-sm leading-relaxed text-foreground"
                  >
                    <p className="whitespace-pre-line">{t}</p>
                    <div className="mt-3">
                      <CopyButton text={t} />
                    </div>
                  </li>
                ))}
              </ul>
              {plan.hashtags.length > 0 && (
                <p className="mt-3 text-sm font-medium text-muted">{plan.hashtags.join(' ')}</p>
              )}
            </section>
          )}

          {plan.businesses.length > 0 && (
            <section>
              <h3 className="font-display text-base font-extrabold text-foreground">
                {toPeople ? 'Negocios aliados que te ayudan a vender' : 'Negocios que te pueden comprar'}
              </h3>
              <ul className="mt-3 space-y-2">
                {plan.businesses.map((b) => (
                  <li
                    key={b.query}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-line bg-raised px-4 py-3"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block font-display font-bold capitalize text-foreground">
                        {b.query}
                      </span>
                      <span className="text-sm text-muted">{b.why}</span>
                    </span>
                    <a
                      href={searchHref(b.query, b.message)}
                      className="bz-press inline-flex min-h-11 items-center rounded-full bg-foreground px-5 text-xs font-extrabold text-background"
                    >
                      Buscar estos
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {plan.places.length > 0 && (
            <section>
              <h3 className="font-display text-base font-extrabold text-foreground">
                Lugares donde se juntan tus compradores
              </h3>
              <p className="mt-1 text-sm text-muted">
                Para ir en persona, pegar un cartel o proponer una alianza.
              </p>
              <ul className="mt-3 space-y-2">
                {plan.places.map((p) => (
                  <li
                    key={p.query}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-line bg-raised px-4 py-3"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block font-display font-bold capitalize text-foreground">
                        {p.query}
                      </span>
                      <span className="text-sm text-muted">{p.why}</span>
                    </span>
                    <a
                      href={searchHref(p.query)}
                      className="bz-press inline-flex min-h-11 items-center rounded-full border border-line bg-surface px-4 text-xs font-bold text-foreground hover:border-accent"
                    >
                      Ver cuáles hay
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </section>
  )
}

export default async function HunterPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; m?: string }>
}) {
  const params = await searchParams
  const prefillQuery = typeof params.q === 'string' ? params.q.slice(0, 60) : ''
  const prefillMessage = typeof params.m === 'string' ? params.m.slice(0, 600) : ''
  const ctx = await getBusinessContext()
  if (!ctx) redirect('/onboarding')
  const { business, role } = ctx
  const toPeople = readHuntPlan(business.settings)?.buyer === 'personas'
  if (!business.enabledModules.includes('cazador') || !can(role, 'campaigns.manage')) {
    return (
      <section className="mx-auto max-w-4xl rounded-[28px] border border-dashed border-line bg-surface/90 px-6 py-12 text-center">
        <p className="font-display text-xl font-extrabold text-foreground">
          El Cazador no está disponible
        </p>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted">
          Enciéndelo en Configuración, o pídeselo al dueño del negocio.
        </p>
      </section>
    )
  }

  const [campaigns, whatsapp] = await Promise.all([
    prisma.campaign.findMany({
      where: { businessId: business.id },
      orderBy: { createdAt: 'desc' },
      include: {
        contacts: {
          select: {
            id: true,
            companyName: true,
            phone: true,
            area: true,
            stage: true,
            lastInboundAt: true,
            lastOutboundAt: true,
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    }),
    prisma.whatsappInstance.findUnique({ where: { businessId: business.id }, select: { status: true } }),
  ])
  const connected = whatsapp?.status === 'CONECTADO'
  const plan = readHuntPlan(business.settings)

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm text-muted">Prospección inteligente</p>
          <h1 className="line-clamp-2 font-display text-[clamp(26px,8vw,38px)] font-extrabold leading-tight tracking-[-0.035em] text-foreground">
            Cazador
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            {toPeople
              ? 'Te dice dónde están tus compradores y te deja todo listo para publicar.'
              : 'Encuentra negocios que podrían comprarte y preséntate por WhatsApp.'}
          </p>
        </div>
        {!connected && (
          <span
            className="bz-tint rounded-full px-4 py-1.5 text-xs font-bold"
            style={{ '--c': '#ffd36b' } as CSSProperties}
          >
            Falta conectar WhatsApp
          </span>
        )}
      </header>

      {toPeople && (
        <section className="grid gap-3 sm:grid-cols-2">
          <Link
            href="/dashboard/grupos"
            className="bz-press block rounded-[28px] bg-tile-violet p-[18px] text-tile-violet-ink"
          >
            <span className="block font-display text-lg font-extrabold">Publicar en grupos de Facebook</span>
            <span className="mt-1 block text-sm opacity-90">
              Cada día te digo en qué grupos publicar, con el texto y las fotos listos.
            </span>
          </Link>
          <Link
            href="/dashboard/grupos#marketplace"
            className="bz-press block rounded-[28px] bg-tile-teal p-[18px] text-tile-teal-ink"
          >
            <span className="block font-display text-lg font-extrabold">Publicación del día en Marketplace</span>
            <span className="mt-1 block text-sm opacity-90">Título, precio, descripción y fotos para copiar.</span>
          </Link>
        </section>
      )}

      <PlanCard plan={plan} />

      <SearchWrapper toPeople={toPeople}>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section
          key={`${prefillQuery}|${prefillMessage}`}
          className="rounded-[28px] border border-line bg-surface/90 p-[18px] sm:p-6"
        >
          <h2
            id="nueva"
            className="mb-4 scroll-mt-24 font-display text-2xl font-extrabold text-foreground"
          >
            Nueva búsqueda
          </h2>
          <ActionForm action={searchProspectsAction} submit="Buscar negocios">
            <label className="block space-y-1.5">
              <span className="block text-sm font-bold text-foreground">Qué negocios buscas</span>
              <input
                name="query"
                required
                minLength={3}
                maxLength={60}
                placeholder="Barbería"
                defaultValue={prefillQuery}
                className={INPUT_CLASS}
              />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="block text-sm font-bold text-foreground">Estado</span>
                <select name="state" defaultValue="9" className={INPUT_CLASS}>
                  {STATES.map((state, index) => (
                    <option key={state} value={index + 1}>
                      {state}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1.5">
                <span className="block text-sm font-bold text-foreground">Municipio o alcaldía</span>
                <input
                  name="municipality"
                  maxLength={60}
                  placeholder="Opcional"
                  className={INPUT_CLASS}
                />
              </label>
            </div>
            <label className="block space-y-1.5">
              <span className="block text-sm font-bold text-foreground">Mensaje</span>
              <textarea
                name="message"
                required
                maxLength={600}
                defaultValue={
                  prefillMessage ||
                  `Hola, {nombre}. Les escribo de ${business.name}. ¿Les puedo contar cómo podemos ayudarles?`
                }
                className={`${INPUT_CLASS} min-h-24`}
              />
              <span className="block text-xs text-muted">
                {`{nombre} se cambia por el nombre del negocio. Al final siempre se agrega: “${OPT_OUT_LINE}”`}
              </span>
            </label>
            <label className="block space-y-1.5">
              <span className="block text-sm font-bold text-foreground">Mensajes por día</span>
              <input
                name="dailyLimit"
                type="number"
                min="1"
                max={MAX_DAILY}
                defaultValue="20"
                required
                className={INPUT_CLASS}
              />
              <span className="block text-xs text-muted">
                Empieza con 5 y sube poco a poco para cuidar tu número.
              </span>
            </label>
          </ActionForm>
        </section>

        <div className="bz-stagger space-y-4">
          {campaigns.length === 0 && (
            <section className="rounded-[28px] border border-dashed border-line bg-surface/90 px-6 py-12 text-center">
              <p className="font-display text-lg font-extrabold text-foreground">
                Aún no hay búsquedas
              </p>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-muted">
                Cuando busques negocios, aquí los revisas antes de escribirles.
              </p>
            </section>
          )}
          {campaigns.map(({ id, name, status, contacts, messageTemplate }) => {
            const written = contacts.filter((c) => c.lastOutboundAt).length
            const replied = contacts.filter((c) => c.lastInboundAt).length
            const hidden = <input type="hidden" name="id" value={id} />
            return (
              <section
                key={id}
                className="rounded-[28px] border border-line bg-surface/90 p-[18px] sm:p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <h2 className="font-display text-xl font-extrabold text-foreground">{name}</h2>
                  <span
                    className="bz-tint rounded-full px-3 py-1 text-xs font-bold"
                    style={{ '--c': STATUS[status].color } as CSSProperties}
                  >
                    {STATUS[status].label}
                  </span>
                </div>
                <p className="mt-1 text-sm text-muted">
                  {contacts.length} negocios · {written} revisados · {replied} respondieron
                </p>
                <details className="my-4 overflow-hidden rounded-[20px] border border-line bg-raised">
                  <summary className="flex min-h-11 cursor-pointer items-center px-4 text-sm font-bold text-foreground">
                    Ver negocios y mensaje
                  </summary>
                  <p className="border-t border-line bg-surface px-4 py-3 text-sm text-foreground">
                    {messageTemplate}
                  </p>
                  <ul className="max-h-80 divide-y divide-line overflow-y-auto border-t border-line px-4">
                    {contacts.map((c) => (
                      <li key={c.id} className="flex justify-between gap-4 py-2.5 text-sm">
                        <span className="min-w-0">
                          <span className="block font-semibold text-foreground">{c.companyName}</span>
                          <span className="text-xs text-muted">{c.area}</span>
                        </span>
                        <span className="shrink-0 text-right text-xs font-bold text-muted">
                          {c.lastInboundAt
                            ? 'Respondió'
                            : c.stage === 'PERDIDO'
                              ? 'Descartado'
                              : c.lastOutboundAt
                                ? 'Escrito'
                                : 'Pendiente'}
                        </span>
                      </li>
                    ))}
                  </ul>
                </details>
                {status === 'BORRADOR' && (
                  <div className="space-y-4">
                    <ActionForm action={startCampaignAction} submit="Empezar a escribir">
                      {hidden}
                      <label className="flex cursor-pointer items-start gap-3 text-sm text-foreground">
                        <input
                          type="checkbox"
                          name="accept"
                          required
                          className="mt-0.5 size-5 shrink-0 accent-accent"
                        />
                        Entiendo que WhatsApp puede bloquear un número que escribe a desconocidos, y usaré uno que no sea mi número principal.
                      </label>
                    </ActionForm>
                    <ActionForm action={deleteDraftAction} submit="Borrar búsqueda" variant="danger">
                      {hidden}
                    </ActionForm>
                  </div>
                )}
                {(status === 'ACTIVA' || status === 'PAUSADA') && (
                  <ActionForm
                    action={toggleCampaignAction}
                    submit={status === 'ACTIVA' ? 'Pausar' : 'Continuar'}
                    variant="secondary"
                  >
                    {hidden}
                    <input
                      type="hidden"
                      name="status"
                      value={status === 'ACTIVA' ? 'PAUSADA' : 'ACTIVA'}
                    />
                  </ActionForm>
                )}
              </section>
            )
          })}
        </div>
      </div>
      </SearchWrapper>
    </div>
  )
}

/** Si le vende a personas, escribir a negocios es secundario: queda plegado. */
function SearchWrapper({ toPeople, children }: { toPeople: boolean; children: ReactNode }) {
  if (!toPeople) return <>{children}</>
  return (
    <details className="group rounded-[28px] border border-line bg-surface/90 p-[18px] sm:p-6">
      <summary className="cursor-pointer list-none">
        <span className="block font-display text-xl font-extrabold text-foreground">
          Escribir a negocios aliados por WhatsApp
        </span>
        <span className="mt-1 block text-sm text-muted">
          Opcional. Cafeterías, papelerías o tiendas que te pueden recomendar, revender o dejarte un exhibidor.
          <span className="ml-1 font-bold text-accent group-open:hidden">Abrir</span>
        </span>
      </summary>
      <div className="mt-5">{children}</div>
    </details>
  )
}
