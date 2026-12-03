import type { PrismaClient, WhatsappInstance } from '@prisma/client'
import { EvolutionClient, EvolutionError, type QrCode } from './evolution'
import { instanceNameFor, webhookUrlFor } from './webhook-token'

export interface WhatsappStatusView {
  status: WhatsappInstance['status']
  phone: string | null
  qr: string | null
  pairingCode: string | null
  connectedAt: Date | null
}

const view = (i: WhatsappInstance | null, qr?: QrCode | null): WhatsappStatusView => ({
  status: i?.status ?? 'DESCONECTADO',
  phone: i?.phone ?? null,
  qr: qr?.base64 ?? i?.lastQr ?? null,
  pairingCode: qr?.pairingCode ?? null,
  connectedAt: i?.connectedAt ?? null,
})

/**
 * Conecta el WhatsApp del negocio: crea la instancia en Evolution si no existe,
 * (re)configura su webhook y devuelve el QR para escanear.
 * Si se pasa `phoneNumber`, Evolution también devuelve un código de vinculación de 8 dígitos.
 */
export async function connectWhatsapp(db: PrismaClient, businessId: string, evo = new EvolutionClient(), phoneNumber?: string): Promise<WhatsappStatusView> {
  const instanceName = instanceNameFor(businessId)
  const webhookUrl = webhookUrlFor(businessId)
  let record = await db.whatsappInstance.findUnique({ where: { businessId } })

  if (record?.status === 'CONECTADO') {
    const state = await evo.connectionState(record.instanceName).catch(() => 'close' as const)
    if (state === 'open') return view(record)
  }

  let qr: QrCode | null = null
  if (!record) {
    try {
      const created = await evo.createInstance(instanceName, webhookUrl)
      qr = created.qrcode ?? null
    } catch (err) {
      // Ya existía en Evolution (p. ej. se borró de nuestra base): se reutiliza.
      if (!(err instanceof EvolutionError) || (err.status !== 403 && err.status !== 409)) throw err
      await evo.setWebhook(instanceName, webhookUrl)
    }
    record = await db.whatsappInstance.create({ data: { businessId, instanceName, status: 'ESPERANDO_QR' } })
  } else {
    await evo.setWebhook(record.instanceName, webhookUrl)
  }

  if (!qr?.base64 || phoneNumber) qr = await evo.connect(record.instanceName, phoneNumber)

  record = await db.whatsappInstance.update({
    where: { id: record.id },
    data: { status: 'ESPERANDO_QR', lastQr: qr?.base64 ?? null, lastQrAt: new Date() },
  })
  return view(record, qr)
}

/** Estado actual (consulta a Evolution para no mostrar datos viejos). */
export async function getWhatsappStatus(db: PrismaClient, businessId: string, evo = new EvolutionClient()): Promise<WhatsappStatusView> {
  const record = await db.whatsappInstance.findUnique({ where: { businessId } })
  if (!record) return view(null)
  const state = await evo.connectionState(record.instanceName).catch(() => null)
  if (state) {
    const status = state === 'open' ? 'CONECTADO' : state === 'connecting' ? 'ESPERANDO_QR' : 'DESCONECTADO'
    if (status !== record.status) {
      const updated = await db.whatsappInstance.update({
        where: { id: record.id },
        data: { status, ...(status === 'CONECTADO' ? { lastQr: null, connectedAt: record.connectedAt ?? new Date() } : {}) },
      })
      return view(updated)
    }
  }
  return view(record)
}

/** Cierra la sesión del teléfono (la instancia queda para reconectar). */
export async function disconnectWhatsapp(db: PrismaClient, businessId: string, evo = new EvolutionClient()): Promise<WhatsappStatusView> {
  const record = await db.whatsappInstance.findUnique({ where: { businessId } })
  if (!record) return view(null)
  await evo.logout(record.instanceName).catch((err) => {
    if (!(err instanceof EvolutionError) || err.status >= 500) throw err
  })
  const updated = await db.whatsappInstance.update({
    where: { id: record.id },
    data: { status: 'DESCONECTADO', lastQr: null, phone: null, connectedAt: null },
  })
  return view(updated)
}

/** Envía texto desde el WhatsApp del negocio. Devuelve el id del mensaje. */
export async function sendFromBusiness(db: PrismaClient, businessId: string, to: string, text: string, evo = new EvolutionClient()): Promise<string | null> {
  const record = await db.whatsappInstance.findUnique({ where: { businessId } })
  if (!record || record.status !== 'CONECTADO') throw new Error('El WhatsApp del negocio no está conectado')
  const res = await evo.sendText(record.instanceName, to, text)
  return res?.key?.id ?? null
}
