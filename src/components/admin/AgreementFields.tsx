import { Field, Input, Textarea } from '@/components/ui'

/** Lo acordado con el cliente: cada negocio paga distinto. */
export function AgreementFields({ agreement, monthlyAmount, nextPaymentAt }: { agreement?: string | null; monthlyAmount?: string; nextPaymentAt?: string }) {
  return (
    <>
      <Field label="Qué acordaron" hint="Con tus palabras: instalación, mensualidad, comisión, trueque…">
        <Textarea name="agreement" defaultValue={agreement ?? ''} placeholder="$1,500 por dejarlo listo y $400 al mes" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Cuota mensual, si hay">
          <Input name="monthlyAmount" type="number" min="0" step="0.01" inputMode="decimal" defaultValue={monthlyAmount} />
        </Field>
        <Field label="Próximo pago">
          <Input name="nextPaymentAt" type="date" defaultValue={nextPaymentAt} />
        </Field>
      </div>
    </>
  )
}
