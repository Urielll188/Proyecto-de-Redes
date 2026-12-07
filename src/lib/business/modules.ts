/**
 * Catálogo de módulos de la plataforma. Cada negocio activa los que necesita
 * (Business.enabledModules guarda las claves).
 */

export const MODULE_KEYS = [
  'marketing',
  'ventas_ia',
  'seguimiento',
  'cazador',
  'pedidos',
  'agenda',
  'administracion',
] as const

export type ModuleKey = (typeof MODULE_KEYS)[number]

export interface ModuleDefinition {
  key: ModuleKey
  name: string
  description: string
  /** Ruta del panel del módulo */
  href: string
  /** Módulos que deben estar activos para que este funcione */
  requires: ModuleKey[]
  /** Necesita una sesión de WhatsApp conectada */
  needsWhatsapp: boolean
}

export const MODULES: Record<ModuleKey, ModuleDefinition> = {
  marketing: {
    key: 'marketing',
    name: 'Marketing y publicación',
    description: 'Fotos, banners y textos con IA; publicación en Instagram, Facebook, TikTok y Estados de WhatsApp.',
    href: '/dashboard/marketing',
    requires: [],
    needsWhatsapp: false,
  },
  ventas_ia: {
    key: 'ventas_ia',
    name: 'Vendedora IA',
    description: 'Responde a los clientes por WhatsApp con tu catálogo, resuelve dudas y cierra ventas o citas.',
    href: '/dashboard/contactos',
    requires: [],
    needsWhatsapp: true,
  },
  seguimiento: {
    key: 'seguimiento',
    name: 'Seguimiento de clientes',
    description: 'Vuelve a escribir a quien te dejó en visto y recuerda pagos, entregas y citas.',
    href: '/dashboard/seguimiento',
    requires: [],
    needsWhatsapp: true,
  },
  cazador: {
    key: 'cazador',
    name: 'Cazador de prospectos',
    description: 'Busca negocios o personas en tu zona y les escribe con límites diarios seguros.',
    href: '/dashboard/cazador',
    requires: [],
    needsWhatsapp: true,
  },
  pedidos: {
    key: 'pedidos',
    name: 'Pedidos y entregas',
    description: 'Registra pedidos, asigna repartidores y controla entregas, cobros y comisiones.',
    href: '/dashboard/pedidos',
    requires: [],
    needsWhatsapp: false,
  },
  agenda: {
    key: 'agenda',
    name: 'Agenda y citas',
    description: 'Citas por WhatsApp, recordatorios automáticos y control de asistencia.',
    href: '/dashboard/agenda',
    requires: [],
    needsWhatsapp: false,
  },
  administracion: {
    key: 'administracion',
    name: 'Administración',
    description: 'Ventas, comisiones del equipo y reportes del negocio.',
    href: '/dashboard/administracion',
    requires: [],
    needsWhatsapp: false,
  },
}

export function isModuleKey(value: string): value is ModuleKey {
  return (MODULE_KEYS as readonly string[]).includes(value)
}

/** Limpia una lista de claves: quita las desconocidas, duplicadas y agrega dependencias. */
export function normalizeModules(keys: readonly string[]): ModuleKey[] {
  const result = new Set<ModuleKey>()
  const add = (k: ModuleKey) => {
    if (result.has(k)) return
    result.add(k)
    MODULES[k].requires.forEach(add)
  }
  keys.filter(isModuleKey).forEach(add)
  return MODULE_KEYS.filter((k) => result.has(k))
}

export function hasModule(enabled: readonly string[], key: ModuleKey): boolean {
  return enabled.includes(key)
}
