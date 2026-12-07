import Link from 'next/link'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { BusinessAccessError, requireBusiness } from '@/lib/business/context'
import { EmptyState, PageHeader, buttonClass } from '@/components/ui'
import { getGroupsDashboardData } from '@/lib/groups/groups'
import { GroupsClient } from '@/components/dashboard/groups/GroupsClient'

export const dynamic = 'force-dynamic'

export default async function GruposPage() {
  let ctx
  try {
    ctx = await requireBusiness({ permission: 'marketing.publish', module: 'marketing' })
  } catch (err) {
    if (err instanceof BusinessAccessError) {
      if (err.code === 'NO_SESSION' || err.code === 'NO_BUSINESS') {
        redirect('/onboarding')
      }
      return (
        <div className="mx-auto max-w-4xl">
          <PageHeader
            title="Grupos de Facebook"
            description="Publica en tus grupos y en Marketplace de forma segura y guiada, sin repetir textos ni saturar grupos."
          />
          <EmptyState
            title={
              err.code === 'MODULE_DISABLED'
                ? 'Este módulo no está activo'
                : 'No tienes permiso para usar Grupos de Facebook'
            }
            description={
              err.code === 'MODULE_DISABLED'
                ? 'Activa el módulo de Marketing y publicación en la configuración de tu negocio para usar esta guía diaria.'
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

  const initialData = await getGroupsDashboardData(prisma, ctx.business.id)

  return <GroupsClient initialData={initialData} />
}
