/**
 * Cliente mínimo de Evolution API v2 (WhatsApp por QR, una instancia por negocio).
 * Docs: https://doc.evolution-api.com/v2
 */

export const EVOLUTION_WEBHOOK_EVENTS = ['MESSAGES_UPSERT', 'CONNECTION_UPDATE', 'QRCODE_UPDATED'] as const

export type ConnectionState = 'open' | 'connecting' | 'close'

export interface QrCode {
  /** data:image/png;base64,... listo para <img src> */
  base64?: string
  pairingCode?: string | null
  code?: string
}

export class EvolutionError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly body: unknown
  ) {
    super(message)
  }
}

export interface EvolutionConfig {
  baseUrl: string
  apiKey: string
  fetchImpl?: typeof fetch
}

export function getEvolutionConfig(): EvolutionConfig {
  const baseUrl = process.env.EVOLUTION_API_URL?.replace(/\/+$/, '')
  const apiKey = process.env.EVOLUTION_API_KEY
  if (!baseUrl || !apiKey) {
    throw new Error('CONFIG ERROR: faltan EVOLUTION_API_URL o EVOLUTION_API_KEY')
  }
  return { baseUrl, apiKey }
}

export class EvolutionClient {
  private readonly fetchImpl: typeof fetch

  constructor(private readonly config: EvolutionConfig = getEvolutionConfig()) {
    this.fetchImpl = config.fetchImpl ?? fetch
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await this.fetchImpl(`${this.config.baseUrl}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', apikey: this.config.apiKey },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    })
    const text = await res.text()
    let data: unknown = text
    try {
      data = text ? JSON.parse(text) : null
    } catch {
      /* respuesta no JSON */
    }
    if (!res.ok) {
      throw new EvolutionError(`Evolution API ${method} ${path} → ${res.status}`, res.status, data)
    }
    return data as T
  }

  /** Crea la instancia y devuelve el primer QR. */
  createInstance(instanceName: string, webhookUrl: string) {
    return this.request<{ instance?: { instanceName: string; status?: string }; qrcode?: QrCode }>('POST', '/instance/create', {
      instanceName,
      integration: 'WHATSAPP-BAILEYS',
      qrcode: true,
      groupsIgnore: true,
      alwaysOnline: false,
      readMessages: false,
      webhook: {
        url: webhookUrl,
        enabled: true,
        byEvents: false,
        base64: false,
        events: EVOLUTION_WEBHOOK_EVENTS,
      },
    })
  }

  setWebhook(instanceName: string, webhookUrl: string) {
    return this.request('POST', `/webhook/set/${encodeURIComponent(instanceName)}`, {
      webhook: { url: webhookUrl, enabled: true, byEvents: false, base64: false, events: EVOLUTION_WEBHOOK_EVENTS },
    })
  }

  /** Pide un QR nuevo (o código de vinculación si se pasa el número). */
  connect(instanceName: string, phoneNumber?: string) {
    const qs = phoneNumber ? `?number=${encodeURIComponent(phoneNumber)}` : ''
    return this.request<QrCode>('GET', `/instance/connect/${encodeURIComponent(instanceName)}${qs}`)
  }

  async connectionState(instanceName: string): Promise<ConnectionState> {
    const r = await this.request<{ instance?: { state?: ConnectionState } }>(
      'GET',
      `/instance/connectionState/${encodeURIComponent(instanceName)}`
    )
    return r.instance?.state ?? 'close'
  }

  logout(instanceName: string) {
    return this.request('DELETE', `/instance/logout/${encodeURIComponent(instanceName)}`)
  }

  deleteInstance(instanceName: string) {
    return this.request('DELETE', `/instance/delete/${encodeURIComponent(instanceName)}`)
  }

  /** `to` acepta número (5215512345678) o JID completo. */
  sendText(instanceName: string, to: string, text: string, delayMs = 1200) {
    return this.request<{ key?: { id?: string } }>('POST', `/message/sendText/${encodeURIComponent(instanceName)}`, {
      number: to,
      text,
      delay: delayMs,
    })
  }

  sendImage(instanceName: string, to: string, imageUrl: string, caption?: string) {
    return this.request<{ key?: { id?: string } }>('POST', `/message/sendMedia/${encodeURIComponent(instanceName)}`, {
      number: to,
      mediatype: 'image',
      media: imageUrl,
      caption,
    })
  }

  /** Verifica qué números tienen WhatsApp (para el cazador). */
  whatsappNumbers(instanceName: string, numbers: string[]) {
    return this.request<Array<{ exists: boolean; jid: string; number: string }>>(
      'POST',
      `/chat/whatsappNumbers/${encodeURIComponent(instanceName)}`,
      { numbers }
    )
  }
}
