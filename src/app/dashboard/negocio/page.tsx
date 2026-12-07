import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getBusinessContext } from '@/lib/business/context'
import { can } from '@/lib/business/permissions'
import {
  extractBusinessFicha,
  extractBusinessStrategy,
} from '@/lib/profile/business-profile-schema'
import { BusinessSettingsClient } from '@/components/dashboard/business/BusinessSettingsClient'

export const dynamic = 'force-dynamic'

export default async function BusinessSettingsPage() {
  const ctx = await getBusinessContext()
  if (!ctx) redirect('/onboarding')

  if (!can(ctx.role, 'business.edit')) {
    return (
      <div className="mx-auto max-w-xl space-y-4 rounded-[28px] border border-line bg-surface/90 p-8 text-center">
        <h1 className="font-display text-2xl font-extrabold text-foreground">Acceso restringido</h1>
        <p className="text-sm text-muted">
          Solo el dueño o un administrador puede editar la configuración de{' '}
          <span className="font-semibold text-foreground">{ctx.business.name}</span>.
        </p>
        <Link
          href="/dashboard"
          className="bz-press inline-flex min-h-11 items-center rounded-full border border-line bg-raised px-5 text-sm font-bold text-foreground"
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
      initialFicha={extractBusinessFicha(ctx.business.settings)}
      initialStrategy={extractBusinessStrategy(ctx.business.settings)}
      canManageModules={can(ctx.role, 'modules.manage')}
    />
  )
}
