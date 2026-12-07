'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { switchBusinessAction } from '@/app/actions/business'
import { Button } from '@/components/ui'

export function OpenBusinessButton({ businessId }: { businessId: string }) {
  const [pending, start] = useTransition()
  const router = useRouter()
  return (
    <Button
      disabled={pending}
      onClick={() =>
        start(async () => {
          const result = await switchBusinessAction(businessId)
          if (result.ok) router.push('/dashboard')
          else toast.error(result.error)
        })
      }
    >
      Configurar este negocio
    </Button>
  )
}
