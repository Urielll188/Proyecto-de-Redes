'use client'

import { useState, useTransition, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import type { MemberRole } from '@prisma/client'
import {
  Archive, Building2, CalendarDays, ChartNoAxesColumn, Contact, CreditCard, Crosshair, House, MessageCircle,
  Package, RotateCcw, Share2, ShieldCheck, ShoppingBag, Sparkles, Users, X, type LucideIcon,
  MessagesSquare,
  Bot,
  Camera,
  PenLine,
  UsersRound,
} from 'lucide-react'
import { toast } from 'sonner'
import { switchBusinessAction } from '@/app/actions/business'
import { NichoProvider } from '@/context/NichoContext'
import { MobileNav, type QuickAction } from '@/components/dashboard/MobileNav'
import { ThemeToggle } from '@/components/ThemeToggle'
import type { ModuleKey } from '@/lib/business/modules'
import { can, ROLE_LABELS, type Permission } from '@/lib/business/permissions'

interface NavItem {
  name: string
  href: string
  icon: LucideIcon
  module?: ModuleKey
  permission?: Permission
}

const NAV: { title: string; items: NavItem[] }[] = [
  {
    title: 'Vender',
    items: [
      { name: 'Clientes', href: '/dashboard/contactos', icon: Contact, permission: 'contacts.view' },
      { name: 'Conversaciones', href: '/dashboard/conversaciones', icon: MessagesSquare, permission: 'contacts.view' },
      { name: 'Probar vendedora', href: '/dashboard/vendedora', icon: Bot, module: 'ventas_ia', permission: 'business.edit' },
      { name: 'WhatsApp', href: '/dashboard/whatsapp', icon: MessageCircle, permission: 'whatsapp.connect' },
      { name: 'Seguimiento', href: '/dashboard/seguimiento', icon: RotateCcw, module: 'seguimiento', permission: 'contacts.view' },
      { name: 'Cazador', href: '/dashboard/cazador', icon: Crosshair, module: 'cazador', permission: 'campaigns.manage' },
    ],
  },
  {
    title: 'Publicar',
    items: [
      { name: 'Crear contenido', href: '/dashboard/marketing', icon: Sparkles, module: 'marketing', permission: 'marketing.publish' },
      { name: 'Contenido guardado', href: '/dashboard/history', icon: Archive, module: 'marketing' },
      { name: 'Grupos de Facebook', href: '/dashboard/grupos', icon: UsersRound, module: 'marketing', permission: 'marketing.publish' },
      { name: 'Redes sociales', href: '/dashboard/channels', icon: Share2, module: 'marketing' },
    ],
  },
  {
    title: 'Operar',
    items: [
      { name: 'Catálogo', href: '/dashboard/catalogo', icon: Package },
      { name: 'Pedidos', href: '/dashboard/pedidos', icon: ShoppingBag, module: 'pedidos', permission: 'orders.view' },
      { name: 'Agenda', href: '/dashboard/agenda', icon: CalendarDays, module: 'agenda', permission: 'appointments.view' },
      { name: 'Reportes', href: '/dashboard/administracion', icon: ChartNoAxesColumn, module: 'administracion', permission: 'reports.view' },
    ],
  },
  {
    title: 'Negocio',
    items: [
      { name: 'Equipo', href: '/dashboard/equipo', icon: Users },
      { name: 'Configuración', href: '/dashboard/negocio', icon: Building2, permission: 'business.edit' },
      { name: 'Créditos y plan', href: '/dashboard/billing', icon: CreditCard },
    ],
  },
]

interface ShellProps {
  children: ReactNode
  userEmail: string
  userName: string
  creditsBalance: number
  isPlatformAdmin: boolean
  activeBusiness: { id: string; name: string; nicheKey: string; enabledModules: string[] }
  activeRole: MemberRole
  memberships: { businessId: string; name: string; role: MemberRole }[]
}

export function DashboardShell({ children, userEmail, userName, creditsBalance, isPlatformAdmin, activeBusiness, activeRole, memberships }: ShellProps) {
  const [open, setOpen] = useState(false)
  const [switching, startSwitch] = useTransition()
  const pathname = usePathname()
  const router = useRouter()
  const close = () => setOpen(false)
  // El generador de contenido dibuja su propia pantalla completa.
  const fullBleed = false

  const changeBusiness = (businessId: string) => {
    if (businessId === 'nuevo') return router.push('/onboarding')
    startSwitch(async () => {
      const result = await switchBusinessAction(businessId)
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      close()
      router.push('/dashboard')
      router.refresh()
    })
  }

  const allowed = (module?: ModuleKey, permission?: Permission) =>
    (!module || activeBusiness.enabledModules.includes(module)) && (!permission || can(activeRole, permission))
  const quickActions: QuickAction[] = [
    { title: 'Subir productos con foto', text: 'La IA los reconoce y te pregunta lo que falta', href: '/dashboard/catalogo?asistente=1', icon: Camera, color: '#eba463', ok: allowed(undefined, 'catalog.edit') },
    { title: 'Crear una publicación', text: 'Textos e imágenes para tus redes', href: '/dashboard/marketing', icon: PenLine, color: '#b9a4ff', ok: allowed('marketing', 'marketing.publish') },
    { title: 'Anotar una venta', text: 'Lo que vendiste en persona', href: '/dashboard/pedidos', icon: ShoppingBag, color: '#5eead4', ok: allowed('pedidos', 'orders.view') },
    { title: 'Buscar compradores', text: 'Tu plan de cacería con IA', href: '/dashboard/cazador', icon: Crosshair, color: '#ff9ecf', ok: allowed('cazador', 'campaigns.manage') },
  ].flatMap(({ ok, ...a }) => (ok ? [a] : []))

  const link = ({ name, href, icon: Icon }: NavItem) => {
    const active = href === '/dashboard' ? pathname === href : pathname.startsWith(href)
    return (
      <Link
        key={href}
        href={href}
        onClick={close}
        aria-current={active ? 'page' : undefined}
        className={`bz-press flex min-h-12 items-center gap-3 rounded-2xl px-2 text-[15px] transition-colors ${
          active ? 'bg-raised font-semibold text-foreground' : 'text-zinc-300 hover:bg-raised hover:text-foreground'
        }`}
      >
        <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${active ? 'bg-accent text-zinc-950' : 'bg-raised text-muted'}`}>
          <Icon className="size-[18px]" aria-hidden />
        </span>
        {name}
      </Link>
    )
  }

  return (
    <div data-dashboard className="flex h-dvh w-full flex-col overflow-hidden bg-background text-zinc-100 lg:flex-row">
      {/* Manchas de color que flotan detrás de todo */}
      <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -left-24 -top-32 size-80 rounded-full bg-accent opacity-[.12] blur-[90px]" />
        <div className="absolute -right-32 -top-10 size-72 rounded-full bg-grape opacity-[.10] blur-[90px]" />
      </div>

      {open && <button type="button" aria-label="Cerrar menú" onClick={close} className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm lg:hidden" />}

      <aside
        className={`fixed inset-y-0 left-0 z-50 w-[86vw] max-w-[340px] shrink-0 flex-col rounded-r-[28px] border-r border-line bg-surface pb-24 lg:rounded-none lg:static lg:z-10 lg:flex lg:w-64 lg:pb-0 ${open ? 'flex [animation:bz-up_.4s_cubic-bezier(.2,.85,.25,1)_both]' : 'hidden'}`}
      >
        <div className="flex items-center justify-between px-5 pt-5">
          <Link href="/dashboard" onClick={close} className="font-display text-2xl font-bold tracking-tight text-white">
            BLITZR
          </Link>
          <span className="flex items-center gap-1">
            <ThemeToggle className="size-11 justify-center rounded-full text-zinc-300 hover:bg-raised hover:text-white" />
            <button type="button" onClick={close} aria-label="Cerrar menú" className="grid size-11 place-items-center lg:hidden">
              <X className="size-5" aria-hidden />
            </button>
          </span>
        </div>

        <div className="px-3 pb-2 pt-4">
          <select
            aria-label="Negocio activo"
            value={activeBusiness.id}
            disabled={switching}
            onChange={(event) => changeBusiness(event.target.value)}
            className="min-h-11 w-full cursor-pointer rounded-lg border border-line bg-raised px-3 text-sm font-semibold text-white disabled:opacity-60"
          >
            {memberships.map((m) => (
              <option key={m.businessId} value={m.businessId}>
                {m.name}
              </option>
            ))}
            <option value="nuevo">Crear otro negocio…</option>
          </select>
        </div>

        <nav aria-label="Principal" className="flex-1 overflow-y-auto px-3 pb-4">
          {link({ name: 'Inicio', href: '/dashboard', icon: House })}
          {NAV.map((group) => {
            const items = group.items.filter(
              (item) =>
                (!item.module || activeBusiness.enabledModules.includes(item.module)) && (!item.permission || can(activeRole, item.permission))
            )
            if (items.length === 0) return null
            return (
              <div key={group.title} className="mt-5">
                <p className="px-3 pb-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-zinc-500">{group.title}</p>
                {items.map(link)}
              </div>
            )
          })}
          {isPlatformAdmin && (
            <div className="mt-5 border-t border-line pt-4">{link({ name: 'Administrador BLITZR', href: '/admin', icon: ShieldCheck })}</div>
          )}
        </nav>

        <div className="border-t border-line px-5 py-4 text-sm">
          <Link href="/dashboard/billing" onClick={close} className="flex justify-between text-zinc-300 hover:text-white">
            Créditos <span className="font-semibold tabular-nums text-accent">{creditsBalance}</span>
          </Link>
          <p className="mt-3 truncate font-medium text-zinc-200">{userName}</p>
          <p className="truncate text-xs text-zinc-500" title={userEmail}>
            {ROLE_LABELS[activeRole]} · {userEmail}
          </p>
        </div>
      </aside>

      {/* El transform hace que los elementos "fixed" de cada pantalla queden dentro del contenido y no tapen el menú. */}
      <div className="relative z-10 min-h-0 min-w-0 flex-1 transform-[translateZ(0)]">
        <NichoProvider userEmail={userEmail}>
          <main className="h-full overflow-y-auto overflow-x-hidden">
            {fullBleed ? children : <div className="mx-auto max-w-6xl px-4 pb-32 pt-6 sm:px-8 sm:pt-10 lg:pb-10">{children}</div>}
          </main>
        </NichoProvider>
      </div>

      <MobileNav onOpenMenu={() => setOpen((v) => !v)} menuOpen={open} actions={quickActions} />
    </div>
  )
}
