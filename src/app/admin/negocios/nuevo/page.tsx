import { registerClientAction } from '@/app/actions/admin'
import { ActionForm } from '@/components/admin/ActionForm'
import { AgreementFields } from '@/components/admin/AgreementFields'
import { Field, Input, PageHeader, Select } from '@/components/ui'
import { NICHES } from '@/lib/business/niches'

export default function NewClientPage() {
  return (
    <div className="max-w-2xl">
      <PageHeader title="Registrar negocio" description="Solo el nombre y el giro son obligatorios. Lo demás lo puedes agregar después." />
      <ActionForm action={registerClientAction} submit="Registrar negocio">
        <Field label="Nombre del negocio">
          <Input name="name" required minLength={2} maxLength={80} autoComplete="off" />
        </Field>
        <Field label="Giro" hint="Activa los módulos que más le sirven.">
          <Select name="nicheKey" defaultValue="general">
            {NICHES.map((niche) => (
              <option key={niche.key} value={niche.key}>
                {niche.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="WhatsApp del negocio" hint="Con lada, por ejemplo 52 55 1234 5678">
          <Input name="whatsappNumber" type="tel" inputMode="tel" />
        </Field>
        <Field label="Correo de Google del cliente" hint="Solo si quiere usar la app. Si ustedes la manejan, déjalo vacío.">
          <Input name="ownerEmail" type="email" />
        </Field>
        <AgreementFields />
      </ActionForm>
    </div>
  )
}
