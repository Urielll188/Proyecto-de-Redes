import Link from 'next/link'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { BusinessAccessError, requireBusiness } from '@/lib/business/context'
import { getNiche } from '@/lib/business/niches'
import { EmptyState, PageHeader, buttonClass } from '@/components/ui'
import { buildStarterExamples } from '@/lib/sales-lab/sales-lab'
import { SalesLabClient } from '@/components/dashboard/sales-lab/SalesLabClient'

export const dynamic = 'force-dynamic'

export default async function VendedoraPage() {
  let ctx
  try {
    ctx = await requireBusiness({ permission: 'business.edit', module: 'ventas_ia' })
  } catch (err) {
    if (err instanceof BusinessAccessError) {
      if (err.code === 'NO_SESSION' || err.code === 'NO_BUSINESS') {
        redirect('/onboarding')
      }
      return (
        <div className="mx-auto max-w-4xl">
          <PageHeader
            title="Probador de la vendedora"
            description="Practica como si fueras un cliente y comprueba cómo responde la IA con tu catálogo real."
          />
          <EmptyState
            title={
              err.code === 'MODULE_DISABLED'
                ? 'Este módulo no está activo'
                : 'Solo el dueño o administrador puede usar el probador'
            }
            description={
              err.code === 'MODULE_DISABLED'
                ? 'Activa el módulo de Vendedora IA en la configuración de tu negocio para practicar conversaciones.'
                : 'Pide al dueño o administrador del negocio que revise tu rol de acceso.'
            }
          >
            {err.code === 'MODULE_DISABLED' ? (
              <Link href="/dashboard/negocio" className={buttonClass('primary')}>
                Ir a configuración del negocio
              </Link>
            ) : (
              <Link href="/dashboard" className={buttonClass('secondary')}>
                Volver al inicio
              </Link>
            )}
          </EmptyState>
        </div>
      )
    }
    throw err
  }

  const offerings = await prisma.offering.findMany({
    where: { businessId: ctx.business.id, isActive: true },
    orderBy: { createdAt: 'asc' },
    take: 60,
    select: {
      id: true,
      name: true,
      type: true,
    },
  })

  const niche = getNiche(ctx.business.nicheKey)
  const starterExamples = buildStarterExamples(
    {
      nicheKey: ctx.business.nicheKey,
      serviceAreas: ctx.business.serviceAreas,
    },
    offerings
  )

  return (
    <SalesLabClient
      businessName={ctx.business.name}
      nicheName={niche.name}
      offeringPluralLabel={niche.offeringLabel.plural}
      offeringsCount={offerings.length}
      initialCredits={ctx.business.creditsBalance}
      starterExamples={starterExamples}
    />
  )
}
