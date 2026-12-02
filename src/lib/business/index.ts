// Contrato público del núcleo multi-negocio. Ver docs/PRODUCTO_V1.md.
// Código de servidor: importar contexto desde '@/lib/business/context'.
export * from './modules'
export * from './niches'
export * from './permissions'
export { createBusinessInput, type CreateBusinessInput } from './service'
