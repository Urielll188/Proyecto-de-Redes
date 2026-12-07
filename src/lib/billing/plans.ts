export type BillingPlanId = 'FREE_TIER' | 'PRO_MONTHLY' | 'AGENCY_SCALE'
export type CreditPackId = 'PACK_50' | 'PACK_200' | 'PACK_600'

export interface SubscriptionPlan {
  id: BillingPlanId
  name: string
  tagline: string
  monthlyPriceMxn: number
  monthlyCredits: number
  highlighted?: boolean
  badge?: string
  features: string[]
  ctaLabel: string
  stripePriceEnvKey?: string
}

export interface CreditPack {
  id: CreditPackId
  name: string
  credits: number
  priceMxn: number
  badge?: string
  description: string
  stripePriceEnvKey: string
}

export const SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: 'FREE_TIER',
    name: 'Gratis',
    tagline: 'Conoce el panel y configura tu negocio. La IA se activa con un plan o una recarga.',
    monthlyPriceMxn: 0,
    monthlyCredits: 0,
    ctaLabel: 'Empezar gratis',
    features: ['Explora todo el panel sin pagar', 'Tu catálogo y tu tienda pública', '1 negocio'],
  },
  {
    id: 'PRO_MONTHLY',
    name: 'Emprendedor',
    tagline: 'Para quien vende por WhatsApp y Facebook y quiere que la IA le ayude todos los días.',
    monthlyPriceMxn: 299,
    monthlyCredits: 150,
    highlighted: true,
    badge: 'Más popular',
    ctaLabel: 'Activar Emprendedor',
    stripePriceEnvKey: 'STRIPE_PRICE_PRO_MONTHLY',
    features: [
      '150 créditos de IA cada mes',
      'Vendedora IA en WhatsApp, Messenger e Instagram',
      'Productos desde fotos y publicaciones listas',
      'Grupos de Facebook y Marketplace guiados',
    ],
  },
  {
    id: 'AGENCY_SCALE',
    name: 'Negocio',
    tagline: 'Para negocios con más clientes, equipo y varios productos al día.',
    monthlyPriceMxn: 699,
    monthlyCredits: 500,
    badge: 'Más créditos',
    ctaLabel: 'Activar Negocio',
    stripePriceEnvKey: 'STRIPE_PRICE_AGENCY_SCALE',
    features: [
      '500 créditos de IA cada mes',
      'Todo lo de Emprendedor',
      'Equipo con permisos, pedidos, agenda y reportes',
      'Cazador de clientes y seguimiento automático',
    ],
  },
]

export const CREDIT_PACKS: CreditPack[] = [
  {
    id: 'PACK_50',
    name: 'Recarga chica',
    credits: 40,
    priceMxn: 99,
    description: 'Para una semana con más movimiento.',
    stripePriceEnvKey: 'STRIPE_PRICE_PACK_50',
  },
  {
    id: 'PACK_200',
    name: 'Recarga mediana',
    credits: 120,
    priceMxn: 249,
    badge: 'Ahorra 16%',
    description: 'Para subir tu catálogo completo y publicar todo el mes.',
    stripePriceEnvKey: 'STRIPE_PRICE_PACK_200',
  },
  {
    id: 'PACK_600',
    name: 'Recarga grande',
    credits: 350,
    priceMxn: 599,
    badge: 'Mejor precio',
    description: 'Para temporadas fuertes o catálogos grandes.',
    stripePriceEnvKey: 'STRIPE_PRICE_PACK_600',
  },
]

export function getSubscriptionPlan(planId: string): SubscriptionPlan | undefined {
  return SUBSCRIPTION_PLANS.find((p) => p.id === planId)
}

export function getCreditPack(packId: string): CreditPack | undefined {
  return CREDIT_PACKS.find((p) => p.id === packId)
}

export function formatPlanLabel(planType: string): string {
  switch (planType) {
    case 'PRO_MONTHLY':
      return 'Emprendedor'
    case 'AGENCY_SCALE':
      return 'Negocio'
    case 'PAY_AS_YOU_GO':
      return 'Pago por Uso'
    case 'FREE_TIER':
    default:
      return 'Gratis'
  }
}
