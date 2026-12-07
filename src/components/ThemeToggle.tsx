'use client'

import { useSyncExternalStore, type MouseEvent } from 'react'
import { Moon, Sun } from 'lucide-react'

export type Theme = 'dark' | 'light'
export const THEME_KEY = 'bz-theme'
const THEME_COLORS: Record<Theme, string> = { dark: '#080707', light: '#f5f3ee' }

/** Se pone en <head> para aplicar el tema guardado antes de pintar (sin parpadeo). */
export const THEME_BOOT_SCRIPT = `try{var t=localStorage.getItem('${THEME_KEY}');if(t==='light'){document.documentElement.dataset.theme='light';var m=document.querySelector('meta[name=theme-color]');if(m)m.content='${THEME_COLORS.light}'}}catch(e){}`

const listeners = new Set<() => void>()
const subscribe = (cb: () => void) => {
  listeners.add(cb)
  return () => listeners.delete(cb)
}
const read = (): Theme => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark')

function apply(theme: Theme) {
  const root = document.documentElement
  if (theme === 'light') root.dataset.theme = 'light'
  else delete root.dataset.theme
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', THEME_COLORS[theme])
  try {
    localStorage.setItem(THEME_KEY, theme)
  } catch {}
  listeners.forEach((cb) => cb())
}

/** Botón sol/luna. El cambio entra como un círculo que crece desde donde tocaste. */
export function ThemeToggle({ className = '', withLabel = false }: { className?: string; withLabel?: boolean }) {
  const theme = useSyncExternalStore(subscribe, read, () => 'dark' as Theme)
  const next: Theme = theme === 'dark' ? 'light' : 'dark'

  const toggle = (event: MouseEvent<HTMLButtonElement>) => {
    const root = document.documentElement
    root.style.setProperty('--wx', `${event.clientX}px`)
    root.style.setProperty('--wy', `${event.clientY}px`)
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!document.startViewTransition || reduced) return apply(next)
    document.startViewTransition(() => apply(next))
  }

  const Icon = theme === 'dark' ? Sun : Moon
  const label = theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'
  return (
    <button type="button" onClick={toggle} aria-label={label} title={label} className={`bz-press inline-flex items-center gap-2 ${className}`}>
      <Icon className="size-[18px] [animation:bz-pop_.6s_cubic-bezier(.3,1.6,.5,1)]" key={theme} aria-hidden />
      {withLabel && <span>{theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}</span>}
    </button>
  )
}
