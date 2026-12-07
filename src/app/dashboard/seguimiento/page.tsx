import Link from 'next/link'
import { redirect } from 'next/navigation'
import { saveFollowUpsAction } from '@/app/actions/followups'
import { ActionForm } from '@/components/admin/ActionForm'
import { Badge, buttonClass, Card, EmptyState, Field, PageHeader, Textarea } from '@/components/ui'
import { getBusinessContext } from '@/lib/business/context'
import { can } from '@/lib/business/permissions'
import { DAILY_LIMIT } from '@/lib/followups/run'
import { readFollowUpSettings } from '@/lib/followups/settings'
import { formatDate } from '@/lib/format'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

export default async function FollowUpsPage() {
  const ctx = await getBusinessContext()
  if (!ctx) redirect('/onboarding')
  const { business, role } = ctx
  if (!business.enabledModules.includes('seguimiento') || !can(role, 'contacts.view')) {
    return <EmptyState title="Seguimiento no está disponible" description="El módulo está apagado en este negocio o tu rol no tiene acceso." />
  }
  const settings = readFollowUpSettings(business.settings)
  const [whatsapp, history] = await Promise.all([
    prisma.whatsappInstance.findUnique({ where: { businessId: business.id }, select: { status: true } }),
    prisma.followUp.findMany({
      where: { businessId: business.id, status: 'ENVIADO' },
      orderBy: { sentAt: 'desc' },
      take: 30,
      include: { contact: { select: { name: true, phone: true, lastInboundAt: true } } },
    }),
  ])
  const connected = whatsapp?.status === 'CONECTADO'

  return (
    <>
      <PageHeader title="Seguimiento" description="Escribe por WhatsApp a quien preguntó y dejó de contestar.">
        <Badge tone={settings.enabled && connected ? 'success' : 'neutral'}>{settings.enabled ? (connected ? 'Encendido' : 'Falta WhatsApp') : 'Apagado'}</Badge>
      </PageHeader>

      {!connected && (
        <Card className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm text-zinc-300">Para enviar mensajes, primero conecta el WhatsApp del negocio.</p>
          <Link href="/dashboard/whatsapp" className={buttonClass('secondary')}>
            Conectar WhatsApp
          </Link>
        </Card>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="mb-4 font-display text-xl font-semibold text-white">Mensajes</h2>
          {can(role, 'campaigns.manage') ? (
            <ActionForm key={JSON.stringify(settings)} action={saveFollowUpsAction} submit="Guardar">
              <label className="flex min-h-11 cursor-pointer items-center gap-3 text-white">
                <input type="checkbox" name="enabled" defaultChecked={settings.enabled} className="size-5 accent-[#eba463]" />
                Enviar seguimientos automáticos
              </label>
              <Field label="Un día después" hint="{nombre} se cambia por el nombre del cliente.">
                <Textarea name="first" defaultValue={settings.first} required maxLength={600} />
              </Field>
              <Field label="Tres días después">
                <Textarea name="second" defaultValue={settings.second} required maxLength={600} />
              </Field>
            </ActionForm>
          ) : (
            <p className="text-sm text-zinc-400">Solo el dueño o un administrador puede cambiar los mensajes.</p>
          )}
          <p className="mt-4 text-sm text-zinc-400">
            Se envían de 9:00 a 19:00, hasta {DAILY_LIMIT} al día. Si el cliente responde o escribe BAJA, se detienen.
          </p>
        </Card>

        <Card>
          <h2 className="mb-4 font-display text-xl font-semibold text-white">Enviados</h2>
          {history.length === 0 ? (
            <p className="text-sm text-zinc-400">Aquí verás a quién se le escribió y si respondió.</p>
          ) : (
            <ul className="divide-y divide-line">
              {history.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-4 py-3 text-sm">
                  <span>
                    <span className="block text-white">{item.contact.name || item.contact.phone}</span>
                    <span className="text-zinc-400">{formatDate(item.sentAt!, business.timezone)}</span>
                  </span>
                  {item.contact.lastInboundAt! > item.sentAt! ? <Badge tone="success">Respondió</Badge> : <Badge>Sin respuesta</Badge>}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  )
}
