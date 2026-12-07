import Link from 'next/link'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { BusinessAccessError, requireBusiness } from '@/lib/business/context'
import { can } from '@/lib/business/permissions'
import { EmptyState, PageHeader, buttonClass } from '@/components/ui'
import {
  getConversationDetail,
  listConversations,
  resolveConversationForContact,
} from '@/lib/conversations/conversations'
import { ConversationsClient } from '@/components/dashboard/conversations/ConversationsClient'

export const dynamic = 'force-dynamic'

interface ConversacionesPageProps {
  searchParams: Promise<{
    chat?: string
    conversationId?: string
    contactId?: string
  }>
}

export default async function ConversacionesPage({ searchParams }: ConversacionesPageProps) {
  let ctx
  try {
    ctx = await requireBusiness({ permission: 'contacts.view' })
  } catch (err) {
    if (err instanceof BusinessAccessError) {
      if (err.code === 'NO_SESSION' || err.code === 'NO_BUSINESS') {
        redirect('/onboarding')
      }
      return (
        <div className="mx-auto max-w-4xl">
          <PageHeader
            title="Conversaciones"
            description="Atiende los chats de WhatsApp de tu negocio desde un solo lugar."
          />
          <EmptyState
            title="No tienes permiso para ver conversaciones"
            description="Pide al dueño o administrador del negocio que revise tu rol de acceso."
          >
            <Link href="/dashboard" className={buttonClass('secondary')}>
              Volver al inicio
            </Link>
          </EmptyState>
        </div>
      )
    }
    throw err
  }

  const canEdit = can(ctx.role, 'contacts.edit')
  const params = await searchParams

  let requestedConversationId: string | null = params.conversationId || params.chat || null
  if (!requestedConversationId && params.contactId) {
    requestedConversationId = await resolveConversationForContact(
      prisma,
      ctx.business.id,
      params.contactId,
      { createIfMissing: canEdit }
    )
  }

  const initialList = await listConversations(prisma, ctx.business.id, { filter: 'all' })

  const selectedId =
    requestedConversationId &&
    initialList.conversations.some((c) => c.id === requestedConversationId)
      ? requestedConversationId
      : initialList.conversations[0]?.id ?? null

  const initialDetail = selectedId
    ? await getConversationDetail(prisma, ctx.business.id, selectedId)
    : null

  return (
    <ConversationsClient
      timezone={ctx.business.timezone}
      canEdit={canEdit}
      initialConversations={initialList.conversations}
      initialCounts={initialList.counts}
      initialWhatsapp={initialList.whatsapp}
      initialMetaChannels={initialList.metaChannels}
      initialSelectedId={initialDetail?.conversation.id ?? null}
      initialMessages={initialDetail?.messages ?? []}
      startInThreadOnMobile={Boolean(requestedConversationId && initialDetail)}
    />
  )
}
