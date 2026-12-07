import 'server-only'
import type { User } from '@prisma/client'
import { ensureAppUser } from '@/lib/business/provision'
import { prisma } from '@/lib/prisma'
import { createClient } from '@/utils/supabase/server'
import { isPlatformAdmin } from './access'

/** Usuario actual solo si es del equipo de BLITZR y su correo está verificado; si no, null. */
export async function getPlatformAdmin(): Promise<User | null> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user?.email_confirmed_at || !isPlatformAdmin(user.email)) return null
  return ensureAppUser(prisma, user)
}
