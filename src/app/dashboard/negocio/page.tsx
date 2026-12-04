import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getBusinessContext } from '@/lib/business/context'
import { can } from '@/lib/business/permissions'
import { BusinessSettingsClient } from '@/components/dashboard/business/BusinessSettingsClient'

export const dynamic = 'force-dynamic'

export default async function BusinessSettingsPage() {
  const ctx = await getBusinessContext()
  if (!ctx) redirect('/onboarding')

  if (!can(ctx.role, 'business.edit')) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-white/10 bg-white/[0.03] p-8 text-center space-y-4">
        <h1 className="text-xl font-bold text-white">Acceso restringido</h1>
        <p className="text-sm text-zinc-400">
          Solo el dueño o un administrador puede editar la configuración de{' '}
          <span className="text-zinc-200 font-medium">{ctx.business.name}</span>.
        </p>
        <Link
          href="/dashboard"
          className="inline-flex items-center px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-sm text-white transition-colors"
        >
          Volver al inicio
        </Link>
      </div>
    )
  }

  return (
    <BusinessSettingsClient
      business={{
        id: ctx.business.id,
        name: ctx.business.name,
        slug: ctx.business.slug,
        nicheKey: ctx.business.nicheKey,
        description: ctx.business.description,
        tone: ctx.business.tone,
        whatsappNumber: ctx.business.whatsappNumber,
        serviceAreas: ctx.business.serviceAreas,
        currency: ctx.business.currency,
        timezone: ctx.business.timezone,
        brandColor: ctx.business.brandColor,
        enabledModules: ctx.business.enabledModules,
      }}
      canManageModules={can(ctx.role, 'modules.manage')}
    />
  )
}
