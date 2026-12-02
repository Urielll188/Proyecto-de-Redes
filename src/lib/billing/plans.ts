export type BillingPlanId = 'FREE_TIER' | 'PRO_MONTHLY' | 'AGENCY_SCALE'
export type CreditPackId = 'PACK_50' | 'PACK_200' | 'PACK_600'

export interface SubscriptionPlan {
  id: BillingPlanId
  name: string
  tagline: string
  monthlyPriceUsd: number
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
  priceUsd: number
  badge?: string
  description: string
  stripePriceEnvKey: string
}

export const SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: 'FREE_TIER',
    name: 'Starter',
    tagline: 'Ideal para probar el motor creativo y validar tu primer flujo.',
    monthlyPriceUsd: 0,
    monthlyCredits: 10,
    ctaLabel: 'Empezar gratis',
    features: [
      '10 créditos IA de bienvenida',
      'Generador de copys, guiones y estrategia CMO',
      'Bóveda de contenido en la nube',
      '1 negocio configurado',
    ],
  },
  {
    id: 'PRO_MONTHLY',
    name: 'Pro Studio',
    tagline: 'Para negocios y marcas que publican a diario en redes y WhatsApp.',
    monthlyPriceUsd: 29,
    monthlyCredits: 150,
    highlighted: true,
    badge: 'Más popular',
    ctaLabel: 'Activar Pro Studio',
    stripePriceEnvKey: 'STRIPE_PRICE_PRO_MONTHLY',
    features: [
      '150 créditos IA cada mes',
      'Estudio fotográfico IA (recorte, escenas y banners)',
      'Publicación directa a Instagram, Facebook y TikTok',
      'Kit de cierre comercial listo para WhatsApp',
      'Hasta 3 negocios y perfiles de marca',
    ],
  },
  {
    id: 'AGENCY_SCALE',
    name: 'Agencia Scale',
    tagline: 'Operación multi-negocio completa con automatización y WhatsApp Gateway.',
    monthlyPriceUsd: 79,
    monthlyCredits: 600,
    badge: 'Multi-Negocio',
    ctaLabel: 'Escalar con Agencia',
    stripePriceEnvKey: 'STRIPE_PRICE_AGENCY_SCALE',
    features: [
      '600 créditos IA cada mes',
      'Negocios y cuentas sociales ilimitadas',
      'Puente bidireccional WhatsApp ↔ Redes con confirmación',
      'Módulos avanzados de prospección, ventas IA y seguimiento',
      'Soporte prioritario y despliegue white-label',
    ],
  },
]

export const CREDIT_PACKS: CreditPack[] = [
  {
    id: 'PACK_50',
    name: 'Recarga Express',
    credits: 50,
    priceUsd: 9,
    description: 'Ideal para lanzar una campaña puntual o renovar banners.',
    stripePriceEnvKey: 'STRIPE_PRICE_PACK_50',
  },
  {
    id: 'PACK_200',
    name: 'Pack Crecimiento',
    credits: 200,
    priceUsd: 29,
    badge: 'Ahorra 19%',
    description: 'Suficiente para un mes intenso de fotos, Reels y guiones.',
    stripePriceEnvKey: 'STRIPE_PRICE_PACK_200',
  },
  {
    id: 'PACK_600',
    name: 'Pack Estudio',
    credits: 600,
    priceUsd: 69,
    badge: 'Mejor valor',
    description: 'Pensado para agencias o catálogos con decenas de productos.',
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
      return 'Pro Studio'
    case 'AGENCY_SCALE':
      return 'Agencia Scale'
    case 'PAY_AS_YOU_GO':
      return 'Pago por Uso'
    case 'FREE_TIER':
    default:
      return 'Starter (Gratis)'
  }
}
