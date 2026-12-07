import type { ReactNode } from 'react'

/** Se vuelve a montar en cada navegación: cada pantalla del panel entra con una animación suave. */
export default function DashboardTemplate({ children }: { children: ReactNode }) {
  return <div className="bz-enter">{children}</div>
}
