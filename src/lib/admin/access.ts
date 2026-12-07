/** Correos del equipo de BLITZR (variable ADMIN_EMAILS, separados por coma). Sin la variable, nadie es administrador. */
export function isPlatformAdmin(email: string | null | undefined, list = process.env.ADMIN_EMAILS): boolean {
  if (!email || !list) return false
  return list
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean)
    .includes(email.trim().toLowerCase())
}
