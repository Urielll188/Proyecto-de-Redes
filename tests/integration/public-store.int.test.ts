/**
 * Pruebas de integración de la Tienda pública `/t/[slug]`.
 */
import { PrismaClient } from '@prisma/client'
import { afterAll, describe, expect, it } from 'vitest'
import { createBusiness } from '@/lib/business/service'
import { createOffering } from '@/lib/catalog/offerings'
import { createContact } from '@/lib/crm/contacts'
import {
  buildStoreShareTemplates,
  buildWhatsappOrderUrl,
  getPublicSitemapStores,
  getPublicStoreBySlug,
} from '@/lib/catalog/public-store'

const url = process.env.TEST_DATABASE_URL
const db = url ? new PrismaClient({ datasources: { db: { url } } }) : null

describe.skipIf(!db)('Tienda pública /t/[slug] (integración)', () => {
  const tag = `store-${Date.now()}`

  afterAll(async () => {
    await db!.whatsappInstance.deleteMany({ where: { business: { name: { startsWith: tag } } } })
    await db!.contact.deleteMany({ where: { business: { name: { startsWith: tag } } } })
    await db!.offering.deleteMany({ where: { business: { name: { startsWith: tag } } } })
    await db!.business.deleteMany({ where: { name: { startsWith: tag } } })
    await db!.user.deleteMany({ where: { email: { startsWith: tag } } })
    await db!.$disconnect()
  })

  it('muestra solo productos activos, arma wa.me solo si WhatsApp está conectado y no filtra datos privados', async () => {
    const owner = await db!.user.create({
      data: { email: `${tag}-owner@x.com`, supabaseAuthId: `${tag}-owner` },
    })
    const biz = await createBusiness(db!, owner.id, {
      name: `${tag} Librería Pública`,
      nicheKey: 'tienda',
      description: 'Libros seleccionados con entrega el mismo día.',
    })
    await db!.business.update({
      where: { id: biz.id },
      data: { creditsBalance: 99, stripeCustomerId: `cus_${tag}` },
    })

    // Creamos un contacto privado que JAMÁS debe aparecer en la tienda pública
    await createContact(db!, biz.id, { phone: '5215510009999', name: 'Cliente Secreto' })

    const active = await createOffering(db!, biz.id, {
      name: 'Cien Años de Soledad',
      type: 'PRODUCT',
      price: 220,
      imageUrls: ['https://storage.test/product-images/biz/cien.jpg'],
      details: {
        facts: ['Autor: Gabriel García Márquez'],
        audience: 'Lectores de novela',
        sellingPoints: ['Tapa dura'],
        faq: [{ q: 'Costo interno proveedor?', a: 'Secreto $80' }],
        condition: 'Nuevo',
        stock: 3,
      },
    })
    await createOffering(db!, biz.id, {
      name: 'Libro Pausado',
      type: 'PRODUCT',
      price: 99,
      isActive: false,
    })

    // 1) Sin WhatsApp conectado: NO debe generar enlace wa.me
    const storeDisconnected = await getPublicStoreBySlug(db!, biz.slug)
    expect(storeDisconnected).not.toBeNull()
    expect(storeDisconnected!.offerings).toHaveLength(1)
    expect(storeDisconnected!.offerings[0].id).toBe(active.id)
    expect(storeDisconnected!.connectedWhatsappPhone).toBeNull()
    expect(storeDisconnected!.offerings[0].whatsappUrl).toBeNull()
    expect(storeDisconnected!.ogImages).toEqual(['https://storage.test/product-images/biz/cien.jpg'])

    // Ningún dato privado ni FAQ interno filtrado
    const serialized = JSON.stringify(storeDisconnected)
    expect(serialized).not.toContain('Cliente Secreto')
    expect(serialized).not.toContain(`cus_${tag}`)
    expect(serialized).not.toContain('Secreto $80')
    expect(serialized).not.toContain('creditsBalance')

    // 2) Con WhatsApp CONECTADO: sí genera enlace wa.me con mensaje exacto
    await db!.whatsappInstance.create({
      data: {
        businessId: biz.id,
        instanceName: `inst-${tag}`,
        status: 'CONECTADO',
        phone: '+52 1 55 4444 3333',
      },
    })

    const storeConnected = await getPublicStoreBySlug(db!, biz.slug)
    expect(storeConnected!.connectedWhatsappPhone).toBe('5215544443333')
    expect(storeConnected!.offerings[0].whatsappUrl).toBe(
      buildWhatsappOrderUrl('5215544443333', 'Cien Años de Soledad')
    )
    expect(storeConnected!.offerings[0].whatsappUrl).toContain(
      'https://wa.me/5215544443333?text=Hola%2C%20me%20interesa%20Cien%20A%C3%B1os%20de%20Soledad'
    )

    // 3) Plantillas para compartir tienda (Marketplace, Grupos, Estados)
    const templates = buildStoreShareTemplates({
      businessName: biz.name,
      storeUrl: `https://blitzr.app/t/${biz.slug}`,
      sampleProducts: ['Cien Años de Soledad'],
    })
    expect(templates).toHaveLength(3)
    expect(templates.map((t) => t.channel)).toEqual([
      'Marketplace',
      'Grupos de Facebook',
      'Estados de WhatsApp',
    ])
    for (const tpl of templates) {
      expect(tpl.text).toContain(`/t/${biz.slug}`)
    }

    // 4) Sitemap: solo incluye negocios con al menos un producto activo
    const bizEmpty = await createBusiness(db!, owner.id, {
      name: `${tag} Sin Activos`,
      nicheKey: 'tienda',
    })
    await createOffering(db!, bizEmpty.id, {
      name: 'Solo Pausado',
      type: 'PRODUCT',
      price: 50,
      isActive: false,
    })

    const sitemapStores = await getPublicSitemapStores(db!)
    const slugs = sitemapStores.map((s) => s.slug)
    expect(slugs).toContain(biz.slug)
    expect(slugs).not.toContain(bizEmpty.slug)
  })
})
