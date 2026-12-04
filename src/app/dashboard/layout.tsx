import { createClient } from '@/utils/supabase/server'
import { prisma } from '@/lib/prisma'
import { redirect } from 'next/navigation'
import { getBusinessContext } from '@/lib/business/context'
import { listMemberships } from '@/lib/business/service'
import { DashboardShell } from '@/components/dashboard/DashboardShell'

export const dynamic = 'force-dynamic'

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const ctx = await getBusinessContext()
  if (!ctx) redirect('/onboarding')

  const [memberships, vaultCount] = await Promise.all([
    listMemberships(prisma, ctx.user.id),
    prisma.contentVault.count({
      where: {
        OR: [
          { businessId: ctx.business.id },
          { userId: ctx.user.id, businessId: null },
        ],
      },
    }),
  ])

  const userEmail = ctx.user.email || user.email || 'usuario@blitzr.ai'
  const userName =
    ctx.user.name || user.user_metadata?.full_name || userEmail.split('@')[0] || 'Usuario'

  return (
    <DashboardShell
      creditsBalance={ctx.business.creditsBalance}
      userEmail={userEmail}
      userName={userName}
      vaultCount={vaultCount}
      activeBusiness={{
        id: ctx.business.id,
        name: ctx.business.name,
        nicheKey: ctx.business.nicheKey,
        enabledModules: ctx.business.enabledModules,
      }}
      activeRole={ctx.role}
      memberships={memberships.map((m) => ({
        businessId: m.business.id,
        name: m.business.name,
        nicheKey: m.business.nicheKey,
        role: m.role,
      }))}
    >
      {children}
    </DashboardShell>
  )
}
