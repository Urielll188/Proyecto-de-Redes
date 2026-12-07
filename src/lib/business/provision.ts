import type { PrismaClient, User } from '@prisma/client'
import { createBusiness } from './service'

export interface AuthIdentity {
  id: string
  email?: string | null
  email_confirmed_at?: string | null
  user_metadata?: { full_name?: string | null; name?: string | null } | null
}

/**
 * Garantiza que el usuario de Supabase Auth exista en la tabla User de la app
 * y que pertenezca al menos a un negocio. Es idempotente: se puede llamar en cada petición.
 * El negocio inicial ("Mi negocio", giro general) se edita después en el panel.
 */
export async function ensureAppUser(db: PrismaClient, auth: AuthIdentity): Promise<User> {
  const email = (auth.email || `${auth.id}@sin-correo.blitzr`).toLowerCase()
  const name = auth.user_metadata?.full_name || auth.user_metadata?.name || null

  let user = await db.user.findUnique({ where: { supabaseAuthId: auth.id } })
  if (!user) {
    try {
      user = await db.user.create({ data: { supabaseAuthId: auth.id, email, name } })
    } catch {
      // Carrera entre dos peticiones simultáneas: el otro ya lo creó.
      user = await db.user.findUniqueOrThrow({ where: { supabaseAuthId: auth.id } })
    }
  }

  if ((await db.businessMember.count({ where: { userId: user.id } })) === 0) {
    const userId = user.id
    const userEmail = user.email
    // Bloqueo por usuario: si dos peticiones llegan a la vez en la primera visita, solo una crea el negocio.
    await db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}))`
      if ((await tx.businessMember.count({ where: { userId } })) > 0) return
      const pending = await tx.businessInvite.findMany({
        where: { email: userEmail, acceptedAt: null, expiresAt: { gt: new Date() } },
      })
      // Correo verificado = la invitación es suya: entra directo al negocio que le prepararon.
      if (auth.email_confirmed_at && pending.length > 0) {
        await tx.businessMember.createMany({
          data: pending.map(({ businessId, role }) => ({ businessId, userId, role })),
          skipDuplicates: true,
        })
        await tx.businessInvite.updateMany({ where: { id: { in: pending.map((i) => i.id) } }, data: { acceptedAt: new Date() } })
        return
      }
      // Si lo invitaron a un negocio, no se le crea uno propio: acepta la invitación desde su enlace.
      if (pending.length === 0) {
        await createBusiness(tx, userId, { name: name ? `Negocio de ${name}`.slice(0, 80) : 'Mi negocio', nicheKey: 'general' })
      }
    })
  }
  return user
}
