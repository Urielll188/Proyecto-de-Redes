import Link from 'next/link'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { BusinessAccessError, requireBusiness } from '@/lib/business/context'
import { EmptyState, PageHeader, buttonClass } from '@/components/ui'
import { getBusinessReport, parseReportPeriod } from '@/lib/reports/reports'
import { ReportsClient } from '@/components/dashboard/reports/ReportsClient'

export const dynamic = 'force-dynamic'

export default async function AdministracionPage(props: {
  searchParams: Promise<{ periodo?: string }>
}) {
  let ctx
  try {
    ctx = await requireBusiness({ permission: 'reports.view', module: 'administracion' })
  } catch (err) {
    if (err instanceof BusinessAccessError) {
      if (err.code === 'NO_SESSION' || err.code === 'NO_BUSINESS') {
        redirect('/onboarding')
      }
      return (
        <div className="mx-auto max-w-4xl">
          <PageHeader
            title="Reportes"
            description="Consulta tus ventas cobradas, pedidos, comisiones y citas en tiempo real."
          />
          <EmptyState
            title={
              err.code === 'MODULE_DISABLED'
                ? 'Este módulo no está activo'
                : 'Solo el dueño o administrador puede ver los reportes'
            }
            description={
              err.code === 'MODULE_DISABLED'
                ? 'Activa el módulo de Administración en la configuración de tu negocio para ver tus números.'
                : 'Tu rol actual no tiene acceso a los reportes financieros del negocio.'
            }
          >
            {err.code === 'MODULE_DISABLED' && (
              <Link href="/dashboard/negocio" className={buttonClass('primary')}>
                Ir a configuración del negocio
              </Link>
            )}
          </EmptyState>
        </div>
      )
    }
    throw err
  }

  const searchParams = await props.searchParams
  const period = parseReportPeriod(searchParams.periodo)
  const report = await getBusinessReport(
    prisma,
    ctx.business.id,
    ctx.business.timezone,
    period
  )

  return (
    <ReportsClient
      businessName={ctx.business.name}
      currency={ctx.business.currency}
      report={report}
    />
  )
}
