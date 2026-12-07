import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import { prisma } from '@/lib/prisma'
import { OnboardingWizard } from '@/components/onboarding/OnboardingWizard'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Configura tu negocio',
  robots: { index: false, follow: false },
}

export default async function OnboardingPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login?next=/onboarding')
  }

  const dbUser = await prisma.user.findUnique({
    where: { supabaseAuthId: user.id },
    select: {
      name: true,
      _count: { select: { memberships: true } },
    },
  })

  const userName =
    dbUser?.name ||
    (typeof user.user_metadata?.full_name === 'string' && user.user_metadata.full_name) ||
    user.email?.split('@')[0] ||
    'emprendedor'

  return (
    <OnboardingWizard
      userName={userName}
      hasExistingBusiness={(dbUser?._count.memberships ?? 0) > 0}
    />
  )
}
