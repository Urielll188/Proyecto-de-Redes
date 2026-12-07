'use client'

import { useEffect, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { BookOpen, House, Menu, MessagesSquare, Plus, type LucideIcon } from 'lucide-react'

interface Tab {
  label: string
  href: string | null // null = abre el menú completo
  icon: LucideIcon
  color: string
  ink: string
}

const TABS: Tab[] = [
  { label: 'Inicio', href: '/dashboard', icon: House, color: '#eba463', ink: '#1a0f05' },
  { label: 'Chats', href: '/dashboard/conversaciones', icon: MessagesSquare, color: '#b9a4ff', ink: '#160d33' },
  { label: 'Catálogo', href: '/dashboard/catalogo', icon: BookOpen, color: '#5eead4', ink: '#042f2a' },
  { label: 'Más', href: null, icon: Menu, color: '#ff9ecf', ink: '#3a0a22' },
]

export interface QuickAction {
  title: string
  text: string
  href: string
  icon: LucideIcon
  color: string
}

/** Barra inferior del celular: ancho completo, fondo sólido y botón + de acciones rápidas al centro. */
export function MobileNav({ onOpenMenu, menuOpen, actions }: { onOpenMenu: () => void; menuOpen: boolean; actions: QuickAction[] }) {
  const pathname = usePathname()
  const [sheet, setSheet] = useState(false)
  const [lastPath, setLastPath] = useState(pathname)

  // Al navegar se cierra el menú de acciones.
  if (pathname !== lastPath) {
    setLastPath(pathname)
    setSheet(false)
  }

  useEffect(() => {
    if (!sheet) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setSheet(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [sheet])

  // Si una pantalla abre una ventana emergente, la barra se esconde para no tapar sus botones.
  const [modalOpen, setModalOpen] = useState(false)
  useEffect(() => {
    const main = document.querySelector('main')
    if (!main) return
    const check = () => setModalOpen(!!main.querySelector('.fixed.inset-0.z-50:not(.pointer-events-none)'))
    check()
    const obs = new MutationObserver(check)
    obs.observe(main, { childList: true, subtree: true })
    return () => obs.disconnect()
  }, [])

  const routeIndex = TABS.findIndex((t) => t.href && (t.href === '/dashboard' ? pathname === t.href : pathname.startsWith(t.href)))
  const active = menuOpen || routeIndex === -1 ? 3 : routeIndex
  
  return (
    <div className={`transition-[opacity,translate] duration-300 lg:hidden ${modalOpen ? 'pointer-events-none translate-y-28 opacity-0' : ''}`} aria-hidden={modalOpen || undefined}>
      <button
        type="button"
        aria-label="Cerrar acciones"
        tabIndex={sheet ? 0 : -1}
        onClick={() => setSheet(false)}
        className={`fixed inset-0 z-40 bg-black/50 backdrop-blur-sm transition-opacity duration-300 ${sheet ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
      />

      {sheet && (
        <div
          role="dialog"
          aria-label="Acciones rápidas"
          className="fixed inset-x-2.5 bottom-[calc(96px+env(safe-area-inset-bottom))] z-50 origin-[50%_100%] rounded-[32px] border border-white/10 bg-surface p-4 shadow-2xl [animation:bz-sheet_.5s_cubic-bezier(.34,1.35,.5,1)_both]"
        >
          <p className="mb-2.5 ml-1.5 font-display text-[22px] font-bold">¿Qué quieres hacer?</p>
          <div className="bz-stagger">
            {actions.map(({ title, text, href, icon: Icon, color }) => (
              <Link key={title} href={href} className="bz-press mb-1.5 flex min-h-[62px] items-center gap-3.5 rounded-[22px] bg-raised px-3">
                <span className="bz-tint grid size-10 shrink-0 place-items-center rounded-[14px]" style={{ '--c': color } as CSSProperties}>
                  <Icon className="size-5" aria-hidden />
                </span>
                <span>
                  <span className="block font-bold">{title}</span>
                  <span className="block text-[13px] text-muted">{text}</span>
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}

      <nav
        aria-label="Secciones"
        className="fixed inset-x-0 bottom-0 z-50 border-t border-line bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl"
      >
        <div className="mx-auto grid h-[68px] max-w-md grid-cols-5 items-center px-1">
          {[TABS[0], TABS[1], null, TABS[2], TABS[3]].map((tab) => {
            if (!tab) {
              return (
                <div key="mas-acciones" className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => setSheet((v) => !v)}
                    aria-label={sheet ? 'Cerrar acciones' : 'Acciones rápidas'}
                    aria-expanded={sheet}
                    className="bz-press bz-rainbow -mt-7 grid size-[60px] place-items-center rounded-full p-[3px] shadow-[0_10px_28px_rgba(0,0,0,.45)]"
                  >
                    <span className="grid size-full place-items-center rounded-full bg-foreground text-background">
                      <Plus
                        className={`size-7 transition-transform duration-500 [transition-timing-function:cubic-bezier(.34,1.56,.64,1)] ${sheet ? 'rotate-[135deg]' : ''}`}
                        strokeWidth={2.6}
                        aria-hidden
                      />
                    </span>
                  </button>
                </div>
              )
            }
            const i = TABS.indexOf(tab)
            const Icon = tab.icon
            const isActive = i === active
            const inner = (
              <>
                <span
                  className="grid h-8 w-14 place-items-center rounded-full transition-[background-color,color] duration-300"
                  style={{ background: isActive ? tab.color : 'transparent', color: isActive ? tab.ink : 'var(--color-muted)' }}
                >
                  <Icon
                    key={isActive ? 'on' : 'off'}
                    className={`size-[22px] ${isActive ? '[animation:bz-pop_.6s_cubic-bezier(.3,1.6,.5,1)]' : ''}`}
                    strokeWidth={2.2}
                    aria-hidden
                  />
                </span>
                <span aria-hidden className={isActive ? 'text-foreground' : 'text-muted'}>
                  {tab.label}
                </span>
              </>
            )
            const className = 'flex min-h-14 flex-col items-center justify-center gap-1 text-[13px] font-semibold'
            return tab.href ? (
              <Link key={tab.label} href={tab.href} aria-label={tab.label} aria-current={isActive ? 'page' : undefined} className={className}>
                {inner}
              </Link>
            ) : (
              <button key={tab.label} type="button" onClick={onOpenMenu} aria-label="Más opciones" aria-expanded={menuOpen} className={className}>
                {inner}
              </button>
            )
          })}
        </div>
      </nav>
    </div>
  )
}
