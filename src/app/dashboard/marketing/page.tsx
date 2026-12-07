import { redirect } from 'next/navigation'
import { ContentStudio } from '@/components/dashboard/content/ContentStudio'
import { getBusinessContext } from '@/lib/business/context'
import { can } from '@/lib/business/permissions'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

/** Crear contenido: elige productos de tu catálogo y la IA arma todo para publicar. */
export default async function MarketingPage() {
  const ctx = await getBusinessContext()
  if (!ctx) redirect('/onboarding')
  const { business, role } = ctx

  if (!business.enabledModules.includes('marketing') || !can(role, 'marketing.publish')) {
    return (
      <section className="mx-auto max-w-4xl rounded-[28px] border border-dashed border-line bg-surface/90 px-6 py-12 text-center">
        <p className="font-display text-xl font-extrabold text-foreground">Crear contenido no está disponible</p>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted">Enciéndelo en Configuración, o pídeselo al dueño del negocio.</p>
      </section>
    )
  }

  const offerings = await prisma.offering.findMany({
    where: { businessId: business.id, isActive: true },
    orderBy: { createdAt: 'desc' },
    take: 200,
    select: { id: true, name: true, price: true, imageUrls: true },
  })

  return (
    <ContentStudio
      businessName={business.name}
      currency={business.currency}
      credits={business.creditsBalance}
      offerings={offerings.map((o) => ({ id: o.id, name: o.name, price: Number(o.price), photo: o.imageUrls[0] ?? null }))}
    />
  )
}
