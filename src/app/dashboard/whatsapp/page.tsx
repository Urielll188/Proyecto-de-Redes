import { redirect } from 'next/navigation'
import { getBusinessContext } from '@/lib/business/context'
import { can } from '@/lib/business/permissions'
import { WhatsappConnectClient } from '@/components/dashboard/whatsapp/WhatsappConnectClient'

export const dynamic = 'force-dynamic'

export default async function WhatsappPage() {
  const ctx = await getBusinessContext()
  if (!ctx) redirect('/login')

  if (!can(ctx.role, 'whatsapp.connect')) {
    return (
      <div className="mx-auto max-w-xl p-8 text-sm text-zinc-300">
        Solo el dueño o un administrador puede conectar el WhatsApp de {ctx.business.name}.
      </div>
    )
  }

  return <WhatsappConnectClient businessName={ctx.business.name} />
}
