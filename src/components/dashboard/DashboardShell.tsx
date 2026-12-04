'use client'

import React, { useState, useEffect, useRef, useTransition } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { motion } from 'framer-motion'
import { toast } from 'sonner'
import type { MemberRole } from '@prisma/client'
import {
  Sparkles,
  Archive,
  CreditCard,
  Share2,
  X,
  Menu,
  Building2,
  ChevronDown,
  Check,
  Plus,
  Users,
  Contact,
  Package,
  Settings,
  MessageSquare,
  Loader2,
} from 'lucide-react'
import { CinematicWarpTransition } from '@/components/transitions/CinematicWarpTransition'
import { can, ROLE_LABELS } from '@/lib/business/permissions'
import { hasModule, MODULES } from '@/lib/business/modules'
import { getNiche } from '@/lib/business/niches'
import { switchBusinessAction } from '@/app/actions/business'

export interface ShellBusinessSummary {
  id: string
  name: string
  nicheKey: string
  enabledModules: string[]
}

export interface ShellMembershipItem {
  businessId: string
  name: string
  nicheKey: string
  role: MemberRole
}

interface ShellProps {
  children: React.ReactNode
  userEmail: string
  userName: string
  creditsBalance: number
  vaultCount: number
  activeBusiness: ShellBusinessSummary
  activeRole: MemberRole
  memberships: ShellMembershipItem[]
}

export function DashboardShell({
  children,
  userEmail,
  userName,
  creditsBalance,
  vaultCount,
  activeBusiness,
  activeRole,
  memberships,
}: ShellProps) {
  const [isDrawerOpen, setIsDrawerOpen] = useState(false)
  const [isSwitcherOpen, setIsSwitcherOpen] = useState(false)
  const [showArrivalWarp, setShowArrivalWarp] = useState(false)
  const [isSwitching, startSwitchTransition] = useTransition()
  const closeTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  const pathname = usePathname()
  const router = useRouter()
  const isRootDashboard = pathname === '/dashboard'

  useEffect(() => {
    let rafId: number | null = null
    try {
      if (typeof window !== 'undefined' && sessionStorage.getItem('blitzr_transition_warp') === 'true') {
        sessionStorage.removeItem('blitzr_transition_warp')
        rafId = requestAnimationFrame(() => setShowArrivalWarp(true))
      }
    } catch {
      // ignore
    }
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId)
    }
  }, [])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsDrawerOpen(false)
        setIsSwitcherOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const handleMouseEnter = () => {
    if (closeTimeoutRef.current) {
      clearTimeout(closeTimeoutRef.current)
      closeTimeoutRef.current = null
    }
    setIsDrawerOpen(true)
  }

  const handleMouseLeave = () => {
    if (closeTimeoutRef.current) clearTimeout(closeTimeoutRef.current)
    closeTimeoutRef.current = setTimeout(() => {
      setIsDrawerOpen(false)
      setIsSwitcherOpen(false)
    }, 280)
  }

  const handleSwitchBusiness = (businessId: string, businessName: string) => {
    if (businessId === activeBusiness.id) {
      setIsSwitcherOpen(false)
      return
    }
    startSwitchTransition(async () => {
      const res = await switchBusinessAction(businessId)
      if (!res.ok) {
        toast.error(res.error)
        return
      }
      toast.success(`Cambiaste a ${businessName}`)
      setIsSwitcherOpen(false)
      setIsDrawerOpen(false)
      router.refresh()
    })
  }

  const niche = getNiche(activeBusiness.nicheKey)
  const catalogLabel =
    niche.offeringLabel.plural.charAt(0).toUpperCase() + niche.offeringLabel.plural.slice(1)

  const needsWhatsappModule = activeBusiness.enabledModules.some(
    (key) => key in MODULES && MODULES[key as keyof typeof MODULES].needsWhatsapp
  )

  const operationItems = [
    ...(hasModule(activeBusiness.enabledModules, 'marketing') || activeBusiness.enabledModules.length === 0
      ? [
          { name: 'Generador AI', href: '/dashboard', icon: Sparkles },
          { name: 'Bóveda de Contenido', href: '/dashboard/history', icon: Archive },
          { name: 'Canales Sociales', href: '/dashboard/integrations', icon: Share2 },
        ]
      : [{ name: 'Inicio', href: '/dashboard', icon: Sparkles }]),
    { name: `Catálogo (${catalogLabel})`, href: '/dashboard/catalogo', icon: Package },
    ...(can(activeRole, 'contacts.view')
      ? [{ name: 'CRM Contactos', href: '/dashboard/contactos', icon: Contact }]
      : []),
    ...(can(activeRole, 'whatsapp.connect') && needsWhatsappModule
      ? [{ name: 'WhatsApp del Negocio', href: '/dashboard/whatsapp', icon: MessageSquare }]
      : []),
  ]

  const managementItems = [
    { name: 'Equipo e Invitaciones', href: '/dashboard/equipo', icon: Users },
    ...(can(activeRole, 'business.edit')
      ? [{ name: 'Perfil y Módulos', href: '/dashboard/negocio', icon: Settings }]
      : []),
    { name: 'Créditos y Facturación', href: '/dashboard/billing', icon: CreditCard },
  ]

  const initial = (userName || userEmail || 'B').charAt(0).toUpperCase()

  return (
    <div className="relative w-full h-screen bg-[#050507] text-zinc-100 overflow-hidden font-sans select-none">
      {/* ================= 1. ZONA SENSIBLE TRIGGER STRIP (BORDE IZQUIERDO) ================= */}
      <div
        className="fixed inset-y-0 left-0 w-5 z-50 flex items-center justify-start cursor-pointer pointer-events-auto"
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onClick={() => setIsDrawerOpen((prev) => !prev)}
        aria-label="Abrir menú de navegación"
      >
        <div
          className={`w-[3px] h-24 my-auto rounded-r-full bg-gradient-to-b from-cyan-400 via-purple-500 to-emerald-400 transition-all duration-300 ${
            isDrawerOpen
              ? 'opacity-0 scale-y-75'
              : 'opacity-60 hover:opacity-100 hover:scale-y-110 shadow-[0_0_12px_rgba(34,211,238,0.5)]'
          }`}
        />
      </div>

      {/* ================= 1.1 BOTÓN DE MARCA / NEGOCIO ACTIVO (SUPERIOR IZQUIERDO) ================= */}
      <button
        type="button"
        onClick={() => setIsDrawerOpen((prev) => !prev)}
        className="fixed top-4 left-4 lg:top-6 lg:left-8 z-40 flex items-center gap-2.5 px-4 py-2 rounded-full bg-white/[0.04] hover:bg-white/[0.08] backdrop-blur-xl border border-white/10 transition-all cursor-pointer pointer-events-auto shadow-[0_4px_24px_rgba(0,0,0,0.4)] group max-w-[60vw] sm:max-w-xs"
        aria-label="Abrir menú de navegación"
      >
        <Menu className="w-4 h-4 text-zinc-300 group-hover:text-white transition-colors shrink-0" />
        <span className="font-bold text-sm tracking-wider text-white shrink-0">BLITZR</span>
        <span className="w-[1px] h-3.5 bg-white/15 shrink-0" />
        <span className="text-xs font-medium text-cyan-300 truncate">{activeBusiness.name}</span>
      </button>

      {/* Overlay backdrop en móvil */}
      {isDrawerOpen && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 lg:hidden"
          onClick={() => setIsDrawerOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* ================= 2. DRAWER MAGNÉTICO FLOTANTE ================= */}
      <motion.aside
        initial={false}
        animate={{ x: isDrawerOpen ? 0 : -320 }}
        transition={{ type: 'spring', damping: 26, stiffness: 240 }}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        className="fixed inset-y-0 left-0 z-50 w-72 md:w-80 bg-[#09090d]/95 backdrop-blur-2xl border-r border-white/10 shadow-[20px_0_50px_rgba(0,0,0,0.8)] flex flex-col justify-between p-6 pointer-events-auto"
      >
        <div className="flex-1 overflow-y-auto pr-1">
          {/* Header de la marca */}
          <div className="flex items-center justify-between mb-5">
            <Link
              href="/dashboard"
              onClick={() => setIsDrawerOpen(false)}
              className="group"
            >
              <h1 className="text-2xl font-black text-white tracking-wider flex items-center gap-1.5">
                BLITZR{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-blue-500 group-hover:from-cyan-300 group-hover:to-blue-400 transition-all">
                  IA
                </span>
              </h1>
              <p className="text-[11px] font-medium text-zinc-500 tracking-wide mt-0.5">
                Plataforma multi-negocio
              </p>
            </Link>
            <button
              type="button"
              onClick={() => setIsDrawerOpen(false)}
              className="p-1.5 text-zinc-400 hover:text-white rounded-lg hover:bg-white/5 transition-colors cursor-pointer"
              aria-label="Cerrar menú"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Selector de Negocio Activo */}
          <div className="mb-6 relative">
            <button
              type="button"
              onClick={() => setIsSwitcherOpen((prev) => !prev)}
              disabled={isSwitching}
              className="w-full flex items-center justify-between gap-2.5 p-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.07] border border-white/10 transition-colors cursor-pointer text-left"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-300 shrink-0">
                  {isSwitching ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Building2 className="w-4 h-4" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white truncate">{activeBusiness.name}</p>
                  <p className="text-[10px] text-zinc-400 truncate">
                    {ROLE_LABELS[activeRole]} · {niche.name.split(' ')[0]}
                  </p>
                </div>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-zinc-400 shrink-0 transition-transform ${
                  isSwitcherOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {isSwitcherOpen && (
              <div className="mt-2 rounded-xl border border-white/15 bg-[#0e0e15] p-1.5 space-y-1 shadow-xl">
                {memberships.map((m) => {
                  const isCurrent = m.businessId === activeBusiness.id
                  return (
                    <button
                      key={m.businessId}
                      type="button"
                      onClick={() => handleSwitchBusiness(m.businessId, m.name)}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                        isCurrent
                          ? 'bg-cyan-500/15 text-cyan-300'
                          : 'text-zinc-300 hover:bg-white/5'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">{m.name}</p>
                        <p className="text-[10px] text-zinc-500">{ROLE_LABELS[m.role]}</p>
                      </div>
                      {isCurrent && <Check className="w-3.5 h-3.5 text-cyan-400 shrink-0" />}
                    </button>
                  )
                })}
                <div className="pt-1 mt-1 border-t border-white/10">
                  <Link
                    href="/onboarding"
                    onClick={() => setIsDrawerOpen(false)}
                    className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-emerald-400 hover:bg-emerald-500/10 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Crear otro negocio
                  </Link>
                </div>
              </div>
            )}
          </div>

          {/* Operación y Módulos */}
          <p className="px-3 mb-2 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
            Operación
          </p>
          <nav className="space-y-1">
            {operationItems.map((item) => {
              const isActive =
                pathname === item.href ||
                (item.href === '/dashboard/integrations' && pathname === '/dashboard/channels')
              const Icon = item.icon
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setIsDrawerOpen(false)}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/30 shadow-[0_0_15px_rgba(6,182,212,0.15)]'
                      : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.04]'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? 'text-cyan-400' : 'text-zinc-500'}`} />
                  <span className="truncate">{item.name}</span>
                </Link>
              )
            })}
          </nav>

          {/* Gestión del Negocio */}
          <div className="mt-6 pt-5 border-t border-white/10">
            <p className="px-3 mb-2 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
              Negocio y equipo
            </p>
            <nav className="space-y-1">
              {managementItems.map((item) => {
                const isActive = pathname === item.href
                const Icon = item.icon
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setIsDrawerOpen(false)}
                    className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                      isActive
                        ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/30 shadow-[0_0_15px_rgba(6,182,212,0.15)]'
                        : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.04]'
                    }`}
                  >
                    <Icon className={`w-4 h-4 ${isActive ? 'text-cyan-400' : 'text-zinc-500'}`} />
                    <span className="truncate">{item.name}</span>
                  </Link>
                )
              })}
            </nav>
          </div>
        </div>

        {/* Footer: Perfil en Drawer */}
        <div className="space-y-3 pt-5 border-t border-white/10">
          <div className="flex items-center gap-3 p-2.5 bg-white/[0.03] border border-white/10 rounded-xl">
            <div className="w-9 h-9 rounded-full bg-emerald-950/60 border border-emerald-500/40 text-emerald-400 flex items-center justify-center font-bold text-sm flex-shrink-0">
              {initial}
            </div>
            <div className="overflow-hidden min-w-0">
              <p className="text-xs font-semibold text-zinc-200 truncate capitalize">
                {userName || 'Usuario Blitzr'}
              </p>
              <p className="text-[11px] text-zinc-500 truncate">{userEmail}</p>
            </div>
          </div>
        </div>
      </motion.aside>

      {/* ================= 3. WIDGET FLOTANTE SUPERIOR DERECHO ================= */}
      <div className="fixed top-4 right-4 lg:top-6 lg:right-6 z-40 flex items-center gap-3 px-4 py-2 rounded-full bg-white/[0.04] backdrop-blur-xl border border-white/10 shadow-[0_4px_24px_rgba(0,0,0,0.4)] pointer-events-auto">
        <Link
          href="/dashboard/history"
          className="flex items-center gap-1.5 text-xs text-zinc-300 hover:text-white transition-colors"
          title="Bóveda de Contenido"
        >
          <Archive className="w-3.5 h-3.5 text-zinc-400" />
          <span className="font-semibold text-zinc-200">{vaultCount}</span>
        </Link>

        <div className="w-[1px] h-3.5 bg-white/15" />

        <Link
          href="/dashboard/billing"
          className="flex items-center gap-1 text-xs text-emerald-400 hover:text-emerald-300 font-semibold transition-colors"
          title="Créditos del negocio y Facturación"
        >
          <span>{creditsBalance}</span>
          <span className="text-emerald-400">⚡</span>
        </Link>

        <div className="w-[1px] h-3.5 bg-white/15" />

        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-full bg-gradient-to-tr from-cyan-500 to-blue-600 text-white flex items-center justify-center font-bold text-xs ring-1 ring-white/20">
            {initial}
          </div>
          <span className="text-xs font-medium text-zinc-200 hidden sm:inline max-w-[120px] truncate">
            {userName}
          </span>
        </div>
      </div>

      {/* Transición cinemática */}
      <CinematicWarpTransition
        active={showArrivalWarp}
        mode="arrival"
        durationMs={850}
        onComplete={() => setShowArrivalWarp(false)}
      />

      {/* ================= 4. CONTENIDO PRINCIPAL ================= */}
      <main
        className={`w-full h-full relative transition-all duration-700 select-text ${
          showArrivalWarp ? 'opacity-90 scale-[0.98]' : 'opacity-100 scale-100'
        } ${
          isRootDashboard
            ? 'overflow-y-auto overflow-x-hidden lg:overflow-hidden'
            : 'overflow-y-auto pt-24 pb-12 px-4 md:px-8 max-w-6xl mx-auto'
        }`}
      >
        {children}
      </main>
    </div>
  )
}
