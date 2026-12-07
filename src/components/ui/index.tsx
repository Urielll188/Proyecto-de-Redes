import type { ComponentProps, ReactNode } from 'react'

/** Piezas visuales de BLITZR. Todo módulo nuevo se arma con estas. */

const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ')

const BUTTON = {
  primary: 'bg-accent text-zinc-950 hover:bg-cyan-300',
  secondary: 'border border-line bg-raised text-zinc-100 hover:border-zinc-600',
  ghost: 'text-zinc-300 hover:bg-raised hover:text-white',
  danger: 'border border-red-900 text-red-300 hover:bg-red-950',
} as const

/** Clases del botón, para usarlas también en enlaces. */
export const buttonClass = (variant: keyof typeof BUTTON = 'primary', extra?: string) =>
  cx(
    'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50',
    BUTTON[variant],
    extra
  )

export function Button({ variant = 'primary', className, type = 'button', ...props }: ComponentProps<'button'> & { variant?: keyof typeof BUTTON }) {
  return <button type={type} className={buttonClass(variant, className)} {...props} />
}

export function PageHeader({ title, description, children }: { title: string; description?: string; children?: ReactNode }) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-balance text-white sm:text-4xl">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-zinc-400">{description}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </header>
  )
}

export function Card({ className, ...props }: ComponentProps<'section'>) {
  return <section className={cx('rounded-xl border border-line bg-surface p-5', className)} {...props} />
}

const CONTROL =
  'min-h-11 w-full rounded-lg border border-line bg-zinc-950 px-3 py-2 text-base text-white placeholder:text-zinc-600 focus:border-accent focus:outline-none sm:text-sm'

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-zinc-200">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-xs text-zinc-400">{hint}</span>}
    </label>
  )
}

export const Input = ({ className, ...props }: ComponentProps<'input'>) => <input className={cx(CONTROL, className)} {...props} />
export const Select = ({ className, ...props }: ComponentProps<'select'>) => <select className={cx(CONTROL, className)} {...props} />
export const Textarea = ({ className, ...props }: ComponentProps<'textarea'>) => <textarea className={cx(CONTROL, 'min-h-24', className)} {...props} />

const BADGE = {
  neutral: 'bg-raised text-zinc-300',
  accent: 'bg-cyan-950 text-cyan-300',
  success: 'bg-emerald-950 text-emerald-300',
  warning: 'bg-yellow-950 text-yellow-200',
  danger: 'bg-red-950 text-red-300',
} as const

export function Badge({ tone = 'neutral', children }: { tone?: keyof typeof BADGE; children: ReactNode }) {
  return <span className={cx('inline-flex items-center whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium', BADGE[tone])}>{children}</span>
}

export function EmptyState({ title, description, children }: { title: string; description: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-line px-6 py-12 text-center">
      <p className="font-display text-lg font-semibold text-white">{title}</p>
      <p className="mx-auto mt-2 max-w-md text-sm text-zinc-400">{description}</p>
      {children && <div className="mt-5 flex justify-center">{children}</div>}
    </div>
  )
}
