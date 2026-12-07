import { redirect } from 'next/navigation'
import { DashboardShell } from '@/components/dashboard/DashboardShell'
import { isPlatformAdmin } from '@/lib/admin/access'
import { getBusinessContext } from '@/lib/business/context'
import { listMemberships } from '@/lib/business/service'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  // El middleware ya exige sesión; sin negocio todavía → alta guiada.
  const ctx = await getBusinessContext()
  if (!ctx) redirect('/onboarding')

  const memberships = await listMemberships(prisma, ctx.user.id)

  return (
    <DashboardShell
      creditsBalance={ctx.business.creditsBalance}
      userEmail={ctx.user.email}
      userName={ctx.user.name || ctx.user.email.split('@')[0]}
      isPlatformAdmin={isPlatformAdmin(ctx.user.email)}
      activeBusiness={{
        id: ctx.business.id,
        name: ctx.business.name,
        nicheKey: ctx.business.nicheKey,
        enabledModules: ctx.business.enabledModules,
      }}
      activeRole={ctx.role}
      memberships={memberships.map((m) => ({ businessId: m.business.id, name: m.business.name, role: m.role }))}
    >
      {children}
    </DashboardShell>
  )
}
