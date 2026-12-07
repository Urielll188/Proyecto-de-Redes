import type { Metadata } from 'next'
import { prisma } from '@/lib/prisma'
import { createClient } from '@/utils/supabase/server'
import { ROLE_LABELS } from '@/lib/business/permissions'
import { findInviteByRawToken, isInviteExpired } from '@/lib/team/invites'
import { AcceptInviteClient } from '@/components/dashboard/team/AcceptInviteClient'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Invitación al equipo',
  robots: { index: false, follow: false },
}

interface InvitePageProps {
  params: Promise<{ token: string }>
}

export default async function InvitePage({ params }: InvitePageProps) {
  const { token } = await params
  const [invite, supabase] = await Promise.all([
    findInviteByRawToken(prisma, token),
    createClient(),
  ])
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!invite) {
    return <AcceptInviteClient token={token} status="NOT_FOUND" />
  }

  if (invite.acceptedAt) {
    return <AcceptInviteClient token={token} status="ALREADY_ACCEPTED" />
  }

  if (isInviteExpired(invite.expiresAt)) {
    return <AcceptInviteClient token={token} status="EXPIRED" />
  }

  return (
    <AcceptInviteClient
      token={token}
      status="VALID"
      businessName={invite.business.name}
      roleLabel={ROLE_LABELS[invite.role]}
      invitedEmail={invite.email}
      inviterName={invite.invitedBy.name || invite.invitedBy.email}
      loggedInEmail={user?.email ?? null}
    />
  )
}
