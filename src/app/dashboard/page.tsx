import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Camera, MessagesSquare, PenLine, Sparkles, UsersRound } from "lucide-react";
import { hasModule } from "@/lib/business/modules";
import type { CSSProperties } from "react";
import { CountUp } from "@/components/dashboard/home/CountUp";
import { ThemeToggle } from "@/components/ThemeToggle";
import { SalesStrategyCard } from "@/components/dashboard/business/SalesStrategyCard";
import { getBusinessContext } from "@/lib/business/context";
import { getHomeSummary } from "@/lib/home/summary";
import { prisma } from "@/lib/prisma";
import { extractBusinessStrategy } from "@/lib/profile/business-profile-schema";

export const dynamic = "force-dynamic";

const FEED_COLORS = [
  "#eba463",
  "#b9a4ff",
  "#5eead4",
  "#ff9ecf",
  "#d4ff3a",
  "#ffd36b",
];
const FLAME = [
  "#ffd36b",
  "#ffc35a",
  "#ffb547",
  "#ff944d",
  "#ff7a3d",
  "#ff6a6f",
  "#ff5fa2",
];

function greeting(timezone: string) {
  const hour = Number(
    new Intl.DateTimeFormat("es-MX", {
      hour: "numeric",
      hourCycle: "h23",
      timeZone: timezone,
    }).format(new Date()),
  );
  return hour < 12
    ? "Buenos días"
    : hour < 19
      ? "Buenas tardes"
      : "Buenas noches";
}

/** Línea de la gráfica de la semana (0–320 de ancho, 0–70 de alto). */
function chartPath(values: number[]) {
  const max = Math.max(1, ...values);
  const points = values.map((v, i) => [
    Math.round((i * 320) / (values.length - 1)),
    Math.round(64 - (v / max) * 56),
  ]);
  const line = points.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(" ");
  return {
    line,
    area: `${line} L320 74 L0 74Z`,
    end: points[points.length - 1],
  };
}

export default async function DashboardPage() {
  const ctx = await getBusinessContext();
  if (!ctx) redirect("/onboarding");
  const { business } = ctx;
  const businessId = business.id;

  const [summary, offerings, whatsapp] = await Promise.all([
    getHomeSummary(prisma, businessId, business.timezone),
    prisma.offering.count({ where: { businessId, isActive: true } }),
    prisma.whatsappInstance.findUnique({
      where: { businessId },
      select: { status: true },
    }),
  ]);

  const strategy = extractBusinessStrategy(business.settings);
  const steps = [
    {
      done: offerings > 0,
      title: "Sube lo que vendes",
      text: "Toma una foto y la IA reconoce tus productos.",
      href: "/dashboard/catalogo?asistente=1",
      cta: "Subir con foto",
    },
    {
      done: whatsapp?.status === "CONECTADO",
      title: "Conecta tu WhatsApp",
      text: "Escanea un código y la vendedora empieza a contestar.",
      href: "/dashboard/whatsapp",
      cta: "Conectar",
    },
    {
      done: business.creditsBalance > 0,
      title: "Activa tus créditos",
      text: "Se usan cada vez que la IA responde o crea algo.",
      href: "/dashboard/billing",
      cta: "Ver créditos",
    },
    {
      done: !!strategy,
      title: "Cuéntale a la IA de tu negocio",
      text: "8 preguntas y te arma tu estrategia de ventas.",
      href: "/dashboard/negocio",
      cta: "Empezar",
    },
  ];
  const next = steps.find((s) => !s.done);
  const idea = next
    ? {
        label: "Tu siguiente paso",
        text: `${next.title}. ${next.text}`,
        href: next.href,
        cta: next.cta,
      }
    : {
        label: "Idea de la IA para hoy",
        text: `${strategy!.readyMessages[0].title}: publícalo en ${strategy!.readyMessages[0].channel}.`,
        href: "#estrategia",
        cta: "Ver el mensaje",
      };

  const mods = business.enabledModules;
  const shortcuts = [
    { title: "Subir libros con foto", href: "/dashboard/catalogo?asistente=1", icon: Camera, color: "#eba463", ok: true },
    { title: "Conversaciones", href: "/dashboard/conversaciones", icon: MessagesSquare, color: "#b9a4ff", ok: true },
    { title: "Crear publicación", href: "/dashboard/marketing", icon: PenLine, color: "#5eead4", ok: hasModule(mods, "marketing") },
    { title: "Grupos de Facebook", href: "/dashboard/grupos", icon: UsersRound, color: "#ff9ecf", ok: hasModule(mods, "marketing") },
  ].filter((a) => a.ok);

  const chart = chartPath(summary.week.map((d) => d.total));
  const noSales = summary.week.every((d) => d.total === 0);
  const credits = business.creditsBalance;
  const ring = 163 * (1 - Math.min(1, credits / Math.max(100, credits)));

  return (
    <>
      <header className="mb-6 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-base text-muted">{greeting(business.timezone)}</p>
          <h1 className="line-clamp-2 break-words font-display text-[clamp(30px,8.5vw,44px)] font-extrabold leading-[1.05] tracking-[-0.035em] text-white">
            {business.name}
          </h1>
        </div>
        <div data-inline className="flex shrink-0 items-center gap-2">
          <ThemeToggle className="bz-glass size-12 justify-center rounded-full border border-line" />
          <Link
            href="/dashboard/billing"
            className="bz-glass bz-press rounded-full border border-line px-4 py-3 text-[15px] font-bold"
          >
            {credits} créditos
          </Link>
        </div>
      </header>

      {summary.feed.length > 0 && (
        <ul
          className="-mx-4 mb-4 flex gap-2.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0"
          aria-label="Lo último que pasó"
        >
          {summary.feed.map((text, i) => (
            <li
              key={i}
              className="bz-tint shrink-0 rounded-full px-4 py-2 text-[15px] font-bold"
              style={{ "--c": FEED_COLORS[i % FEED_COLORS.length] } as CSSProperties}
            >
              {text}
            </li>
          ))}
        </ul>
      )}

      <div className="bz-stagger grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <section className="relative col-span-2 overflow-hidden rounded-[28px] border border-line bg-surface/90 p-5">
          <div className="flex items-start justify-between gap-2">
            <h2 className="text-base font-semibold text-muted">Vendido hoy</h2>
            {summary.changeVsYesterday !== null && (
              <span className="rounded-full bg-lime px-3 py-1 text-sm font-extrabold text-[#121212]">
                {summary.changeVsYesterday >= 0 ? "+" : ""}
                {summary.changeVsYesterday}% vs ayer
              </span>
            )}
          </div>
          <p className="mt-1 font-display text-[72px] font-extrabold leading-none tracking-[-0.045em] tabular-nums text-white">
            <CountUp value={summary.salesToday} prefix="$" />
          </p>
          <div className={`relative mt-4 ${noSales ? "h-12" : "h-[110px]"}`}>
            <svg
              viewBox="0 0 320 74"
              preserveAspectRatio="none"
              className="block h-full w-full overflow-visible"
              role="img"
              aria-label="Ventas cobradas de los últimos 7 días"
            >
              <defs>
                <linearGradient id="bz-line" x1="0" x2="1">
                  <stop offset="0" stopColor="#eba463" />
                  <stop offset=".5" stopColor="#ffd36b" />
                  <stop offset="1" stopColor="#ff5fa2" />
                </linearGradient>
                <linearGradient id="bz-area" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0" stopColor="#ffd36b" stopOpacity=".3" />
                  <stop offset="1" stopColor="#ffd36b" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path
                d={chart.area}
                fill="url(#bz-area)"
                className="[animation:bz-fade_1s_.9s_both]"
              />
              <path
                d={chart.line}
                fill="none"
                stroke="url(#bz-line)"
                strokeWidth="4"
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{
                  strokeDasharray: 400,
                  ["--len" as string]: 400,
                  animation: "bz-draw 1.3s .2s cubic-bezier(.4,0,.2,1) both",
                }}
              />
            </svg>
            {/* El punto va fuera del SVG para que no se aplaste cuando la gráfica se estira */}
            <span
              aria-hidden
              className="absolute -ml-1.5 -mt-1.5 size-3 rounded-full bg-pink [animation:bz-beat_1.4s_1.4s_ease-in-out_infinite]"
              style={{ left: "100%", top: `${(chart.end[1] / 74) * 100}%` }}
            />
          </div>
          <p className="mt-2 text-[15px] leading-snug text-muted">
            {noSales
              ? "Aún no hay ventas cobradas esta semana. Márcalas como pagadas en Pedidos."
              : "Últimos 7 días"}
          </p>
          <span
            aria-hidden
            className="absolute inset-y-0 left-0 w-2/5 bg-linear-to-r from-transparent via-white/[.07] to-transparent [animation:bz-sheen_3.5s_1.5s_ease-in-out_infinite]"
          />
        </section>

        <Link
          href="/dashboard/conversaciones"
          className="bz-press relative flex min-h-[200px] flex-col justify-between overflow-hidden rounded-[28px] border border-line bg-tile-violet p-5 text-tile-violet-ink"
        >
          <span
            className={`size-4 rounded-full bg-tile-violet-ink ${summary.waiting ? "[animation:bz-beat_1.2s_ease-in-out_infinite]" : "opacity-40"}`}
            aria-hidden
          />
          <span>
            <span className="block font-display text-[64px] font-extrabold leading-none">
              {summary.waiting}
            </span>
            <span className="mt-1 block text-lg font-bold leading-tight">
              {summary.waiting === 1
                ? "cliente te espera"
                : "clientes te esperan"}
            </span>
          </span>
          <span
            aria-hidden
            className="absolute -right-6 -top-6 size-[90px] rounded-full border-[14px] border-tile-violet-ink opacity-15 [animation:bz-float_4s_ease-in-out_infinite]"
          />
        </Link>

        <Link
          href="/dashboard/billing"
          className="bz-press flex min-h-[200px] flex-col justify-between rounded-[28px] border border-line bg-tile-teal p-5 text-tile-teal-ink"
        >
          <svg width="76" height="76" viewBox="0 0 64 64" aria-hidden>
            <circle
              cx="32"
              cy="32"
              r="26"
              fill="none"
              stroke="currentColor"
              strokeOpacity=".18"
              strokeWidth="8"
            />
            <circle
              cx="32"
              cy="32"
              r="26"
              fill="none"
              stroke="currentColor"
              strokeWidth="8"
              strokeLinecap="round"
              transform="rotate(-90 32 32)"
              style={{
                strokeDasharray: 163,
                strokeDashoffset: ring,
                transition: "stroke-dashoffset 1.2s cubic-bezier(.4,0,.2,1)",
              }}
            />
          </svg>
          <span>
            <span className="block font-display text-[44px] font-extrabold leading-none tabular-nums">
              <CountUp value={credits} duration={900} />
            </span>
            <span className="mt-1 block text-lg font-bold leading-tight">
              créditos de IA
            </span>
          </span>
        </Link>

        <section className="col-span-2 rounded-[28px] border border-line bg-surface/90 p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-white">
              <svg
                width="26"
                height="26"
                viewBox="0 0 24 24"
                aria-hidden
                className={
                  summary.activeStreak
                    ? "[animation:bz-flame_1.2s_ease-in-out_infinite]"
                    : "opacity-40 grayscale"
                }
              >
                <path
                  d="M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-3 2-4 2-7 2 1 3 3 3 5 1-2 1-5 0-9z"
                  fill="#ff7a3d"
                />
                <path
                  d="M12 13c1 1.5 2 2.5 2 4a2 2 0 0 1-4 0c0-1.5 1-2 2-4z"
                  fill="#ffd36b"
                />
              </svg>
              {summary.activeStreak > 1
                ? `${summary.activeStreak} días seguidos con clientes`
                : summary.activeStreak === 1
                  ? "Hoy ya te escribieron"
                  : "Días con clientes esta semana"}
            </h2>
          </div>
          <ol className="mt-4 grid grid-cols-7 gap-2">
            {summary.activeDays.map((d, i) => (
              <li key={i} className="text-center">
                <span
                  className={`mb-1.5 block h-12 rounded-[12px] ${d.today ? "ring-2 ring-pink ring-offset-2 ring-offset-background" : ""} ${d.active && d.today ? "[animation:bz-flame_1.4s_ease-in-out_infinite]" : ""}`}
                  style={{
                    background: d.active ? FLAME[i] : "var(--color-raised)",
                  }}
                />
                <span className="text-sm font-semibold text-muted">
                  {d.label}
                  <span className="sr-only">
                    {d.active ? ": hubo clientes" : ": sin mensajes"}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </section>

        <section className="relative col-span-2 overflow-hidden rounded-[30px] p-0.5">
          <span
            aria-hidden
            className="bz-rainbow absolute left-1/2 top-1/2 -ml-[400px] -mt-[400px] size-[800px] [animation:bz-spin_5s_linear_infinite]"
          />
          <div className="relative h-full rounded-[28px] bg-surface p-5">
            <p className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-[0.1em] text-muted">
              <Sparkles
                className="size-4 text-gold [animation:bz-spin_4s_linear_infinite]"
                aria-hidden
              />
              {idea.label}
            </p>
            <p className="mb-4 mt-2 text-[21px] font-bold leading-snug text-white">
              {idea.text}
            </p>
            <Link
              href={idea.href}
              className="bz-press inline-flex min-h-14 items-center gap-2 rounded-full bg-foreground px-6 text-lg font-extrabold text-background"
            >
              {idea.cta} <ArrowRight className="size-5" aria-hidden />
            </Link>
          </div>
        </section>

        {shortcuts.map(({ title, href, icon: Icon, color }) => (
          <Link
            key={href}
            href={href}
            className="bz-press flex min-h-[132px] flex-col justify-between gap-3 rounded-[28px] border border-line bg-surface/90 p-5"
          >
            <span
              className="bz-tint grid size-12 place-items-center rounded-2xl"
              style={{ "--c": color } as CSSProperties}
            >
              <Icon className="size-6" aria-hidden />
            </span>
            <span className="text-lg font-bold leading-tight text-white">{title}</span>
          </Link>
        ))}
      </div>

      {strategy && (
        <div id="estrategia" className="mt-8 scroll-mt-6">
          <SalesStrategyCard businessName={business.name} strategy={strategy} />
        </div>
      )}
    </>
  );
}
