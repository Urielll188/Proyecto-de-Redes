import type { MetaChannel } from './parse'

const GRAPH_BASE_URL = 'https://graph.facebook.com/v21.0'

export class MetaGraphError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly fbCode?: number
  ) {
    super(message)
    this.name = 'MetaGraphError'
  }
}

export interface MetaGraphClientOptions {
  fetchImpl?: typeof fetch
  baseUrl?: string
}

export class MetaGraphClient {
  private readonly fetchImpl: typeof fetch
  private readonly baseUrl: string

  constructor(options: MetaGraphClientOptions = {}) {
    this.fetchImpl = options.fetchImpl ?? fetch
    this.baseUrl = (options.baseUrl ?? GRAPH_BASE_URL).replace(/\/+$/, '')
  }

  private async postJson<T>(
    path: string,
    accessToken: string,
    body: Record<string, unknown>
  ): Promise<T> {
    const url = `${this.baseUrl}/${path.replace(/^\/+/, '')}`
    const res = await this.fetchImpl(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(body),
    })

    const data = (await res.json().catch(() => null)) as
      | (T & { error?: { message?: string; code?: number } })
      | null

    if (!res.ok || data?.error) {
      throw new MetaGraphError(
        data?.error?.message || `Error de Meta Graph API (${res.status})`,
        res.status,
        data?.error?.code
      )
    }

    return (data ?? {}) as T
  }

  /** Envía un mensaje directo por Messenger o Instagram DM. */
  async sendDirectMessage(params: {
    channel: MetaChannel
    platformId: string
    accessToken: string
    recipientId: string
    text: string
  }): Promise<string | null> {
    const res = await this.postJson<{ message_id?: string; id?: string }>(
      `${params.platformId}/messages`,
      params.accessToken,
      {
        recipient: { id: params.recipientId },
        messaging_type: 'RESPONSE',
        message: { text: params.text },
      }
    )
    return res.message_id ?? res.id ?? null
  }

  /** Responde en público a un comentario de Página de Facebook o de Instagram. */
  async replyToCommentPublic(params: {
    channel: MetaChannel
    commentId: string
    accessToken: string
    message: string
  }): Promise<string | null> {
    const edge = params.channel === 'INSTAGRAM' ? 'replies' : 'comments'
    const res = await this.postJson<{ id?: string }>(
      `${params.commentId}/${edge}`,
      params.accessToken,
      { message: params.message }
    )
    return res.id ?? null
  }

  /** Envía respuesta privada al autor de un comentario vía `/{comment-id}/private_replies`. */
  async sendPrivateReplyToComment(params: {
    commentId: string
    accessToken: string
    message: string
  }): Promise<string | null> {
    const res = await this.postJson<{ id?: string; message_id?: string }>(
      `${params.commentId}/private_replies`,
      params.accessToken,
      { message: params.message }
    )
    return res.message_id ?? res.id ?? null
  }
}
