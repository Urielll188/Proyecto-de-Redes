import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { buttonClass } from '@/components/ui'
import { getPlatformAdmin } from '@/lib/admin/session'

export const metadata: Metadata = { title: 'Administrador — BLITZR' }
export const dynamic = 'force-dynamic'

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  if (!(await getPlatformAdmin())) notFound()
  return (
    <div className="min-h-dvh bg-background">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-8">
          <Link href="/admin" className="flex min-h-11 items-center gap-2 font-display text-xl font-bold text-white">
            BLITZR <span className="font-sans text-sm font-normal text-zinc-400">Administrador</span>
          </Link>
          <Link href="/dashboard" className={buttonClass('ghost')}>
            Ir al panel
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-10">{children}</main>
    </div>
  )
}
