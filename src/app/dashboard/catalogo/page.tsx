import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { getBusinessContext } from '@/lib/business/context'
import { getNiche } from '@/lib/business/niches'
import { can } from '@/lib/business/permissions'
import { listOfferings, serializeOffering } from '@/lib/catalog/offerings'
import { CatalogClient } from '@/components/dashboard/catalog/CatalogClient'

export const dynamic = 'force-dynamic'

export default async function CatalogPage({ searchParams }: { searchParams: Promise<{ asistente?: string }> }) {
  const { asistente } = await searchParams
  const ctx = await getBusinessContext()
  if (!ctx) redirect('/onboarding')

  const niche = getNiche(ctx.business.nicheKey)
  const offerings = await listOfferings(prisma, ctx.business.id)

  return (
    <CatalogClient
      businessName={ctx.business.name}
      businessSlug={ctx.business.slug}
      appUrl={process.env.NEXT_PUBLIC_APP_URL || ''}
      currency={ctx.business.currency}
      defaultType={ctx.business.kind === 'SERVICES' ? 'SERVICE' : 'PRODUCT'}
      offeringLabel={niche.offeringLabel}
      canEdit={can(ctx.role, 'catalog.edit')}
      initialOfferings={offerings.map(serializeOffering)}
      openAssistant={asistente === '1' && can(ctx.role, 'catalog.edit')}
    />
  )
}
