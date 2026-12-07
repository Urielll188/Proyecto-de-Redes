'use client'

import { useActionState, type ReactNode } from 'react'
import type { FormResult } from '@/app/actions/admin'
import { Button } from '@/components/ui'

/** Formulario con su botón y su mensaje de resultado. */
export function ActionForm({
  action,
  submit,
  variant,
  children,
}: {
  action: (state: FormResult | null, form: FormData) => Promise<FormResult>
  submit: string
  variant?: 'primary' | 'secondary' | 'danger'
  children: ReactNode
}) {
  const [state, formAction, pending] = useActionState(action, null)
  return (
    <form action={formAction} className="space-y-4">
      {children}
      <Button type="submit" variant={variant} disabled={pending}>
        {pending ? 'Guardando…' : submit}
      </Button>
      <p role="status" className={`text-sm empty:hidden ${state?.ok ? 'text-emerald-300' : 'text-red-300'}`}>
        {state?.message}
      </p>
    </form>
  )
}
