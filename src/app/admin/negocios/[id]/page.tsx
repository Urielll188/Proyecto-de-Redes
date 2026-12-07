import Link from 'next/link'
import { notFound } from 'next/navigation'
import { giveAccessAction, recordPaymentAction, updateAgreementAction } from '@/app/actions/admin'
import { ActionForm } from '@/components/admin/ActionForm'
import { AgreementFields } from '@/components/admin/AgreementFields'
import { OpenBusinessButton } from '@/components/admin/OpenBusinessButton'
import { Card, Field, Input, PageHeader, Select } from '@/components/ui'
import { PAYMENT_METHODS } from '@/lib/admin/clients'
import { getPlatformAdmin } from '@/lib/admin/session'
import { getNiche } from '@/lib/business/niches'
import { formatDate, formatMoney } from '@/lib/format'
import { prisma } from '@/lib/prisma'

const dateInput = (value?: Date | null) => value?.toISOString().slice(0, 10)

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await getPlatformAdmin()
  if (!admin) notFound()
  const business = await prisma.business.findUnique({
    where: { id: (await params).id },
    include: {
      clientAccount: true,
      payments: { orderBy: { createdAt: 'desc' }, take: 50 },
      members: { include: { user: { select: { email: true } } } },
      invites: { where: { acceptedAt: null, expiresAt: { gt: new Date() } }, select: { email: true } },
    },
  })
  if (!business) notFound()
  const account = business.clientAccount
  const hidden = <input type="hidden" name="businessId" value={business.id} />

  return (
    <>
      <Link href="/admin" className="inline-flex min-h-11 items-center text-sm text-zinc-400 hover:text-white">
        Todos los negocios
      </Link>
      <PageHeader title={business.name} description={`${getNiche(business.nicheKey).name} · ${business.creditsBalance} créditos`}>
        {business.members.some((m) => m.userId === admin.id) && <OpenBusinessButton businessId={business.id} />}
      </PageHeader>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="mb-4 font-display text-xl font-semibold text-white">Registrar pago</h2>
          <ActionForm action={recordPaymentAction} submit="Guardar pago">
            {hidden}
            <Field label="Concepto">
              <Input name="concept" required placeholder="Instalación, mensualidad de diciembre…" />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={`Monto (${business.currency})`}>
                <Input name="amount" type="number" min="0" step="0.01" inputMode="decimal" required />
              </Field>
              <Field label="Forma de pago">
                <Select name="method">
                  {PAYMENT_METHODS.map((method) => (
                    <option key={method}>{method}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Créditos que le das" hint="Número negativo para corregir un error.">
                <Input name="credits" type="number" step="1" defaultValue="0" required />
              </Field>
              <Field label="Próximo pago" hint="Vacío: no cambia.">
                <Input name="nextPaymentAt" type="date" />
              </Field>
            </div>
          </ActionForm>
        </Card>

        <Card>
          <h2 className="mb-4 font-display text-xl font-semibold text-white">Acuerdo</h2>
          <ActionForm key={account?.updatedAt.toISOString()} action={updateAgreementAction} submit="Guardar acuerdo">
            {hidden}
            <AgreementFields agreement={account?.agreement} monthlyAmount={account?.monthlyAmount?.toString()} nextPaymentAt={dateInput(account?.nextPaymentAt)} />
          </ActionForm>
        </Card>

        <Card>
          <h2 className="mb-4 font-display text-xl font-semibold text-white">Pagos</h2>
          {business.payments.length === 0 ? (
            <p className="text-sm text-zinc-400">Aún no hay pagos de este negocio.</p>
          ) : (
            <ul className="divide-y divide-line">
              {business.payments.map((p) => (
                <li key={p.id} className="flex justify-between gap-4 py-3 text-sm">
                  <span className="min-w-0">
                    <span className="block text-white">{p.concept}</span>
                    <span className="text-zinc-400">
                      {formatDate(p.createdAt)} · {p.method}
                    </span>
                  </span>
                  <span className="text-right tabular-nums">
                    <span className="block font-semibold text-white">{formatMoney(p.amount, p.currency)}</span>
                    {p.credits !== 0 && <span className="text-zinc-400">{p.credits > 0 ? '+' : ''}{p.credits} créditos</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <h2 className="mb-2 font-display text-xl font-semibold text-white">Quién puede entrar</h2>
          <ul className="mb-5 space-y-1 text-sm text-zinc-300">
            {business.members.map((m) => (
              <li key={m.id} className="break-all">{m.user.email}</li>
            ))}
            {business.invites.map((i) => (
              <li key={i.email} className="break-all">{i.email} (aún no entra)</li>
            ))}
          </ul>
          <ActionForm action={giveAccessAction} submit="Dar acceso">
            {hidden}
            <Field label="Correo de Google del cliente">
              <Input name="email" type="email" required />
            </Field>
          </ActionForm>
        </Card>
      </div>
    </>
  )
}
