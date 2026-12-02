import type { BusinessKind } from '@prisma/client'
import type { ModuleKey } from './modules'

/**
 * Plantillas de giro. Al registrarse, el negocio elige una; la plantilla define
 * qué módulos se activan y cómo se presenta la IA. Todo es editable después.
 * Agregar un giro nuevo = agregar una entrada aquí (sin tocar código de módulos).
 */
export interface NicheTemplate {
  key: string
  name: string
  kind: BusinessKind
  modules: ModuleKey[]
  /** Cómo se llama a lo que vende el negocio */
  offeringLabel: { singular: string; plural: string }
  /** Datos que la vendedora IA debe juntar para cerrar */
  closingFields: string[]
  /** Tono sugerido para la IA */
  defaultTone: string
}

export const NICHES: NicheTemplate[] = [
  {
    key: 'tienda',
    name: 'Tienda o venta de productos',
    kind: 'PRODUCTS',
    modules: ['marketing', 'ventas_ia', 'seguimiento', 'pedidos', 'administracion'],
    offeringLabel: { singular: 'producto', plural: 'productos' },
    closingFields: ['nombre', 'dirección de entrega', 'teléfono', 'forma de pago'],
    defaultTone: 'Cercano, claro y directo; responde con precios exactos y nunca inventa productos.',
  },
  {
    key: 'distribuidor',
    name: 'Distribuidor o venta a negocios (B2B)',
    kind: 'PRODUCTS',
    modules: ['marketing', 'ventas_ia', 'seguimiento', 'cazador', 'pedidos', 'administracion'],
    offeringLabel: { singular: 'producto', plural: 'productos' },
    closingFields: ['nombre del negocio', 'nombre del encargado', 'dirección de entrega', 'forma de pago'],
    defaultTone: 'Profesional y práctico; habla de ahorro, calidad y tiempos de entrega.',
  },
  {
    key: 'consultorio',
    name: 'Consultorio o clínica',
    kind: 'SERVICES',
    modules: ['marketing', 'ventas_ia', 'seguimiento', 'agenda', 'administracion'],
    offeringLabel: { singular: 'servicio', plural: 'servicios' },
    closingFields: ['nombre del paciente', 'motivo de consulta', 'fecha y hora preferida'],
    defaultTone: 'Amable, profesional y empático; no da diagnósticos, agenda la cita.',
  },
  {
    key: 'taller',
    name: 'Taller mecánico o servicio técnico',
    kind: 'SERVICES',
    modules: ['marketing', 'ventas_ia', 'seguimiento', 'agenda', 'administracion'],
    offeringLabel: { singular: 'servicio', plural: 'servicios' },
    closingFields: ['nombre', 'vehículo o equipo', 'falla o servicio', 'fecha y hora preferida'],
    defaultTone: 'Directo y confiable; explica en palabras sencillas y da rangos de precio honestos.',
  },
  {
    key: 'belleza',
    name: 'Estética, barbería o spa',
    kind: 'SERVICES',
    modules: ['marketing', 'ventas_ia', 'seguimiento', 'agenda'],
    offeringLabel: { singular: 'servicio', plural: 'servicios' },
    closingFields: ['nombre', 'servicio', 'fecha y hora preferida'],
    defaultTone: 'Cálido y entusiasta; sugiere servicios complementarios sin presionar.',
  },
  {
    key: 'restaurante',
    name: 'Restaurante o comida',
    kind: 'PRODUCTS',
    modules: ['marketing', 'ventas_ia', 'pedidos', 'administracion'],
    offeringLabel: { singular: 'platillo', plural: 'menú' },
    closingFields: ['nombre', 'pedido', 'dirección o recoger en local', 'forma de pago'],
    defaultTone: 'Rápido y amigable; confirma el pedido completo y el total antes de cerrar.',
  },
  {
    key: 'profesional',
    name: 'Servicios profesionales (agencia, consultor, freelance)',
    kind: 'SERVICES',
    modules: ['marketing', 'ventas_ia', 'seguimiento', 'cazador', 'agenda', 'administracion'],
    offeringLabel: { singular: 'servicio', plural: 'servicios' },
    closingFields: ['nombre', 'empresa', 'necesidad', 'fecha para llamada'],
    defaultTone: 'Consultivo y seguro; hace preguntas para entender la necesidad antes de cotizar.',
  },
  {
    key: 'general',
    name: 'Otro giro',
    kind: 'MIXED',
    modules: ['marketing', 'ventas_ia', 'seguimiento'],
    offeringLabel: { singular: 'producto o servicio', plural: 'catálogo' },
    closingFields: ['nombre', 'qué necesita', 'cómo contactarlo'],
    defaultTone: 'Amable, claro y honesto; nunca inventa información que no esté en el catálogo.',
  },
]

export function getNiche(key: string): NicheTemplate {
  return NICHES.find((n) => n.key === key) ?? NICHES.find((n) => n.key === 'general')!
}
