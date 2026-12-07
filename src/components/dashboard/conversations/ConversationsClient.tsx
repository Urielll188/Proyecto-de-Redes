'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import {
  ArrowLeft,
  Bot,
  Camera,
  Clock,
  Hand,
  MessageCircle,
  MessageSquare,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  UserRound,
  WifiOff,
} from 'lucide-react'
import { CONTACT_STAGE_LABELS, MESSAGE_AUTHOR_LABELS } from '@/lib/crm/contacts'
import type {
  ConversationCounts,
  ConversationFilter,
  SerializedConversationSummary,
  SerializedMessage,
  WhatsappConnectionInfo,
} from '@/lib/conversations/conversations'
import type { MetaConnectionsStatus } from '@/lib/meta/account-lookup'
import type { ConversationChannel } from '@/lib/meta/parse'

interface ConversationsClientProps {
  timezone: string
  canEdit: boolean
  initialConversations: SerializedConversationSummary[]
  initialCounts: ConversationCounts
  initialWhatsapp: WhatsappConnectionInfo
  initialMetaChannels?: MetaConnectionsStatus
  initialSelectedId: string | null
  initialMessages: SerializedMessage[]
  startInThreadOnMobile?: boolean
}

const POLL_INTERVAL_MS = 10_000

const AVATAR_COLORS = [
  '#eba463',
  '#b9a4ff',
  '#5eead4',
  '#ff5fa2',
  '#d4ff3a',
  '#ffd36b',
  '#7c5cff',
]

const FILTER_OPTIONS: { key: ConversationFilter; label: string; shortLabel: string }[] = [
  { key: 'needs_human', label: 'Necesitan persona', shortLabel: 'Esperan' },
  { key: 'all', label: 'Todos', shortLabel: 'Todos' },
  { key: 'ai', label: 'Atiende la IA', shortLabel: 'Con IA' },
]

function avatarColorFor(seed: string): string {
  let hash = 0
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0
  }
  return AVATAR_COLORS[hash % AVATAR_COLORS.length]
}

function contactInitials(contact: SerializedConversationSummary['contact']): string {
  const source = (contact.name || contact.companyName || '').trim()
  if (source) {
    const parts = source.split(/\s+/).filter(Boolean)
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
    }
    return source.slice(0, 2).toUpperCase()
  }
  if (contact.phone.startsWith('fb:')) return 'FB'
  if (contact.phone.startsWith('ig:')) return 'IG'
  const digits = contact.phone.replace(/\D/g, '')
  return digits.slice(-2) || 'CL'
}

function formatChatTime(iso: string, timezone: string): string {
  try {
    const date = new Date(iso)
    const now = new Date()
    const sameDay =
      new Intl.DateTimeFormat('es-MX', {
        timeZone: timezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(date) ===
      new Intl.DateTimeFormat('es-MX', {
        timeZone: timezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(now)

    if (sameDay) {
      return new Intl.DateTimeFormat('es-MX', {
        timeZone: timezone,
        hour: '2-digit',
        minute: '2-digit',
      }).format(date)
    }
    return new Intl.DateTimeFormat('es-MX', {
      timeZone: timezone,
      day: 'numeric',
      month: 'short',
    }).format(date)
  } catch {
    return new Date(iso).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })
  }
}

function formatMessageTimestamp(iso: string, timezone: string): string {
  try {
    return new Intl.DateTimeFormat('es-MX', {
      timeZone: timezone,
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso))
  } catch {
    return new Date(iso).toLocaleString('es-MX')
  }
}

function contactDisplayName(contact: SerializedConversationSummary['contact']): string {
  if (contact.name) return contact.name
  if (contact.companyName) return contact.companyName
  if (contact.phone.startsWith('fb:')) return `Messenger · ${contact.phone.slice(3, 11)}`
  if (contact.phone.startsWith('ig:')) return `Instagram · ${contact.phone.slice(3, 11)}`
  return `+${contact.phone}`
}

function contactHandleLabel(contact: SerializedConversationSummary['contact']): string {
  if (contact.phone.startsWith('fb:')) return `Messenger · ${contact.phone.slice(3)}`
  if (contact.phone.startsWith('ig:')) return `Instagram · ${contact.phone.slice(3)}`
  return `+${contact.phone}`
}

function ChannelPill({ channel }: { channel: ConversationChannel }) {
  if (channel === 'INSTAGRAM') {
    return (
      <span
        className="bz-tint inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold"
        style={{ '--c': '#ff5fa2' } as CSSProperties}
      >
        <Camera className="size-3" aria-hidden />
        Instagram
      </span>
    )
  }
  if (channel === 'MESSENGER') {
    return (
      <span
        className="bz-tint inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold"
        style={{ '--c': '#b9a4ff' } as CSSProperties}
      >
        <MessageSquare className="size-3" aria-hidden />
        Messenger
      </span>
    )
  }
  return (
    <span
      className="bz-tint inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold"
      style={{ '--c': '#5eead4' } as CSSProperties}
    >
      <MessageCircle className="size-3" aria-hidden />
      WhatsApp
    </span>
  )
}

function StatusPill({ color, label }: { color: string; label: string }) {
  return (
    <span
      className="bz-tint inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold"
      style={{ '--c': color } as CSSProperties}
    >
      {label}
    </span>
  )
}

function mediaLabel(mediaType: string | null): string {
  if (!mediaType) return 'Mensaje sin texto'
  const lower = mediaType.toLowerCase()
  if (lower.includes('image')) return 'Imagen adjunta'
  if (lower.includes('audio')) return 'Nota de voz o audio'
  if (lower.includes('video')) return 'Video adjunto'
  if (lower.includes('document')) return 'Documento adjunto'
  if (lower.includes('sticker')) return 'Sticker'
  return `Archivo (${mediaType})`
}

export function ConversationsClient({
  timezone,
  canEdit,
  initialConversations,
  initialCounts,
  initialWhatsapp,
  initialMetaChannels = { messengerConnected: false, instagramConnected: false },
  initialSelectedId,
  initialMessages,
  startInThreadOnMobile = false,
}: ConversationsClientProps) {
  const [conversations, setConversations] = useState<SerializedConversationSummary[]>(initialConversations)
  const [counts, setCounts] = useState<ConversationCounts>(initialCounts)
  const [whatsapp, setWhatsapp] = useState<WhatsappConnectionInfo>(initialWhatsapp)
  const [metaChannels, setMetaChannels] = useState<MetaConnectionsStatus>(initialMetaChannels)
  const [filter, setFilter] = useState<ConversationFilter>('all')
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(initialSelectedId)
  const [messages, setMessages] = useState<SerializedMessage[]>(initialMessages)
  const [mobileView, setMobileView] = useState<'list' | 'thread'>(
    startInThreadOnMobile && initialSelectedId ? 'thread' : 'list'
  )

  const [loadingMessages, setLoadingMessages] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [togglingAi, setTogglingAi] = useState(false)
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)

  const messagesEndRef = useRef<HTMLDivElement | null>(null)
  const selectedIdRef = useRef<string | null>(selectedId)
  const filterRef = useRef<ConversationFilter>(filter)
  const searchRef = useRef<string>(search)

  useEffect(() => {
    selectedIdRef.current = selectedId
  }, [selectedId])

  useEffect(() => {
    filterRef.current = filter
  }, [filter])

  useEffect(() => {
    searchRef.current = search
  }, [search])

  const selectedConversation = useMemo(
    () => conversations.find((c) => c.id === selectedId) ?? null,
    [conversations, selectedId]
  )

  const visibleConversations = useMemo(() => {
    const q = search.trim().toLowerCase()
    const qDigits = q.replace(/\D/g, '')
    return conversations.filter((item) => {
      if (filter === 'needs_human' && !item.needsHuman) return false
      if (filter === 'ai' && !item.aiEnabled) return false
      if (!q) return true
      return (
        (item.contact.name ?? '').toLowerCase().includes(q) ||
        (item.contact.companyName ?? '').toLowerCase().includes(q) ||
        item.contact.phone.includes(q) ||
        (qDigits.length >= 3 && item.contact.phone.includes(qDigits)) ||
        (item.lastMessage?.body ?? '').toLowerCase().includes(q)
      )
    })
  }, [conversations, filter, search])

  const fetchConversationList = useCallback(async (silent = true) => {
    if (!silent) setRefreshing(true)
    try {
      const res = await fetch('/api/conversations?filter=all', { cache: 'no-store' })
      if (!res.ok) return
      const data = await res.json()
      if (!data.ok) return
      setConversations(data.conversations)
      setCounts(data.counts)
      setWhatsapp(data.whatsapp)
      if (data.metaChannels) setMetaChannels(data.metaChannels)
    } catch {
      // Silencioso en refrescos automáticos
    } finally {
      if (!silent) setRefreshing(false)
    }
  }, [])

  const fetchMessagesFor = useCallback(async (conversationId: string, showSpinner = false) => {
    if (showSpinner) setLoadingMessages(true)
    try {
      const res = await fetch(`/api/conversations/${conversationId}`, { cache: 'no-store' })
      if (!res.ok) return
      const data = await res.json()
      if (!data.ok) return
      if (selectedIdRef.current !== conversationId) return
      setMessages(data.messages)
      setWhatsapp(data.whatsapp)
      if (data.metaChannels) setMetaChannels(data.metaChannels)
      setConversations((prev) =>
        prev.map((c) => (c.id === data.conversation.id ? data.conversation : c))
      )
    } catch {
      // Ignora fallos temporales de red
    } finally {
      if (showSpinner) setLoadingMessages(false)
    }
  }, [])

  const handleSelectConversation = useCallback(
    async (conversationId: string) => {
      setFeedback(null)
      setSelectedId(conversationId)
      setMobileView('thread')
      await fetchMessagesFor(conversationId, true)
    },
    [fetchMessagesFor]
  )

  const handleManualRefresh = useCallback(async () => {
    await fetchConversationList(false)
    if (selectedIdRef.current) {
      await fetchMessagesFor(selectedIdRef.current, false)
    }
  }, [fetchConversationList, fetchMessagesFor])

  // Refresco automático cada 10 segundos solo mientras la pestaña esté visible.
  useEffect(() => {
    const tick = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return
      void fetchConversationList(true)
      if (selectedIdRef.current) {
        void fetchMessagesFor(selectedIdRef.current, false)
      }
    }

    const timer = window.setInterval(tick, POLL_INTERVAL_MS)
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        tick()
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [fetchConversationList, fetchMessagesFor])

  // Scroll al último mensaje cuando cambia el chat o llega uno nuevo.
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [selectedId, messages.length])

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if (!selectedConversation || !canEdit) return
    const text = draft.trim()
    if (!text) return
    if (selectedConversation.contact.optedOut) {
      setFeedback({
        kind: 'error',
        text: 'Este contacto pidió BAJA y no quiere recibir más mensajes.',
      })
      return
    }
    const isSelectedChannelConnected =
      selectedConversation.channel === 'WHATSAPP'
        ? whatsapp.connected
        : selectedConversation.channel === 'INSTAGRAM'
          ? metaChannels.instagramConnected
          : metaChannels.messengerConnected

    if (!isSelectedChannelConnected) {
      const label =
        selectedConversation.channel === 'WHATSAPP'
          ? 'WhatsApp'
          : selectedConversation.channel === 'INSTAGRAM'
            ? 'Instagram'
            : 'Messenger'
      setFeedback({
        kind: 'error',
        text: `La cuenta de ${label} no está conectada. Conéctala para poder responder.`,
      })
      return
    }
    if (selectedConversation.channel !== 'WHATSAPP' && !selectedConversation.withinMetaWindow) {
      setFeedback({
        kind: 'error',
        text: 'Pasaron más de 24 horas desde el último mensaje. Meta no permite responder fuera de esa ventana.',
      })
      return
    }

    setSending(true)
    setFeedback(null)
    try {
      const res = await fetch(`/api/conversations/${selectedConversation.id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      })
      const data = await res.json()
      if (!res.ok || !data.ok) {
        setFeedback({
          kind: 'error',
          text: data.error || 'No se pudo enviar el mensaje.',
        })
        return
      }

      setDraft('')
      setMessages((prev) => {
        if (prev.some((m) => m.id === data.message.id)) return prev
        return [...prev, data.message]
      })
      setConversations((prev) => {
        const next = prev.map((c) => (c.id === data.conversation.id ? data.conversation : c))
        return next.sort(
          (a, b) => new Date(b.lastActivityAt).getTime() - new Date(a.lastActivityAt).getTime()
        )
      })
      void fetchConversationList(true)
      const channelSentLabel =
        selectedConversation.channel === 'INSTAGRAM'
          ? 'Instagram'
          : selectedConversation.channel === 'MESSENGER'
            ? 'Messenger'
            : 'WhatsApp'
      setFeedback({ kind: 'ok', text: `Mensaje enviado por ${channelSentLabel}.` })
    } catch {
      setFeedback({ kind: 'error', text: 'Error de conexión al enviar el mensaje.' })
    } finally {
      setSending(false)
    }
  }

  const handleToggleAi = async (nextAiEnabled: boolean) => {
    if (!selectedConversation || !canEdit) return
    setTogglingAi(true)
    setFeedback(null)
    try {
      const res = await fetch(`/api/conversations/${selectedConversation.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ aiEnabled: nextAiEnabled }),
      })
      const data = await res.json()
      if (!res.ok || !data.ok) {
        setFeedback({
          kind: 'error',
          text: data.error || 'No se pudo cambiar el modo de atención.',
        })
        return
      }

      setConversations((prev) =>
        prev.map((c) => (c.id === data.conversation.id ? data.conversation : c))
      )
      void fetchConversationList(true)
      setFeedback({
        kind: 'ok',
        text: nextAiEnabled
          ? 'La vendedora IA volverá a responder en este chat.'
          : 'Chat pausado para atención de una persona.',
      })
    } catch {
      setFeedback({ kind: 'error', text: 'Error de conexión al actualizar el chat.' })
    } finally {
      setTogglingAi(false)
    }
  }

  const countForFilter = (key: ConversationFilter): number => {
    if (key === 'needs_human') return counts.needsHuman
    if (key === 'ai') return counts.ai
    return counts.all
  }

  const selectedChannelConnected = !selectedConversation
    ? false
    : selectedConversation.channel === 'WHATSAPP'
      ? whatsapp.connected
      : selectedConversation.channel === 'INSTAGRAM'
        ? metaChannels.instagramConnected
        : metaChannels.messengerConnected

  const selectedWindowExpired =
    Boolean(selectedConversation) &&
    selectedConversation!.channel !== 'WHATSAPP' &&
    !selectedConversation!.withinMetaWindow

  const canSendInSelected =
    Boolean(selectedConversation) &&
    canEdit &&
    selectedChannelConnected &&
    !selectedWindowExpired &&
    !selectedConversation?.contact.optedOut

  const selectedAvatarColor = selectedConversation
    ? avatarColorFor(selectedConversation.contact.id || selectedConversation.contact.phone)
    : '#eba463'

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-muted">Bandeja unificada</p>
          <h1 className="font-display text-[32px] font-extrabold leading-tight tracking-[-0.035em] text-foreground sm:text-[38px]">
            Conversaciones
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Lee y responde mensajes de WhatsApp, Messenger e Instagram o devuélvelos a la vendedora IA.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleManualRefresh()}
          disabled={refreshing}
          className="bz-glass bz-press inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-line px-4 text-sm font-bold text-foreground disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RefreshCw className={`size-4 ${refreshing ? 'animate-spin' : ''}`} aria-hidden />
          Actualizar
        </button>
      </header>

      {!whatsapp.connected && (
        <section className="bz-enter rounded-[28px] border border-line bg-surface/90 p-[18px]">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span
                className="bz-tint grid size-11 shrink-0 place-items-center rounded-[16px]"
                style={{ '--c': '#ffd36b' } as CSSProperties}
              >
                <WifiOff className="size-5" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="font-display text-base font-bold text-foreground">
                  El WhatsApp del negocio no está conectado
                </p>
                <p className="mt-0.5 text-sm text-muted">
                  Puedes leer el historial, pero necesitas conectar tu WhatsApp para enviar respuestas desde aquí.
                </p>
              </div>
            </div>
            <Link
              href="/dashboard/whatsapp"
              className="bz-press inline-flex min-h-12 shrink-0 items-center justify-center rounded-full bg-foreground px-5 text-sm font-extrabold text-background"
            >
              Conectar WhatsApp
            </Link>
          </div>
        </section>
      )}

      {conversations.length === 0 ? (
        <section className="bz-enter rounded-[28px] border border-dashed border-line bg-surface/90 px-6 py-12 text-center">
          <div
            className="bz-tint mx-auto mb-4 grid size-14 place-items-center rounded-[20px]"
            style={{ '--c': '#b9a4ff' } as CSSProperties}
          >
            <MessageCircle className="size-7" aria-hidden />
          </div>
          <p className="font-display text-xl font-extrabold text-foreground">
            Todavía no hay conversaciones
          </p>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted">
            Cuando un cliente te escriba por WhatsApp, Messenger o Instagram, o abras un chat desde Contactos, aparecerá aquí con todo su historial.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/dashboard/whatsapp"
              className="bz-press inline-flex min-h-12 items-center justify-center rounded-full bg-foreground px-6 text-sm font-extrabold text-background"
            >
              Revisar WhatsApp
            </Link>
            <Link
              href="/dashboard/contactos"
              className="bz-press inline-flex min-h-12 items-center justify-center rounded-full border border-line bg-raised px-5 text-sm font-bold text-foreground"
            >
              Ir a contactos
            </Link>
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[360px_minmax(0,1fr)]">
          {/* Columna izquierda: lista tipo chat */}
          <section
            className={`flex min-w-0 flex-col rounded-[28px] border border-line bg-surface/90 p-3.5 sm:p-[18px] ${
              mobileView === 'thread' ? 'hidden lg:flex' : 'flex'
            }`}
          >
            {/* Filtros */}
            <div className="flex flex-wrap gap-2">
              {FILTER_OPTIONS.map((option) => {
                const active = filter === option.key
                const count = countForFilter(option.key)
                const hasAlert = option.key === 'needs_human' && count > 0
                return (
                  <button
                    key={option.key}
                    type="button"
                    onClick={() => setFilter(option.key)}
                    className={`bz-press inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full px-3 text-xs font-bold transition-colors ${
                      active
                        ? 'bg-foreground text-background'
                        : 'border border-line bg-raised text-muted hover:text-foreground'
                    }`}
                  >
                    <span className="truncate">{option.label}</span>
                    <span
                      className={`inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-extrabold ${
                        hasAlert && !active
                          ? 'bg-pink text-background'
                          : active
                            ? 'bg-background/20 text-background'
                            : 'bg-surface text-foreground'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                )
              })}
            </div>

            {/* Buscador */}
            <div className="relative mt-3">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted"
                aria-hidden
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por nombre o teléfono"
                aria-label="Buscar conversación"
                className="min-h-11 w-full rounded-full border border-line bg-raised pl-10 pr-4 text-sm text-foreground placeholder:text-muted focus:border-accent focus:outline-none"
              />
            </div>

            {/* Lista de chats */}
            <div className="bz-stagger mt-3 max-h-[65vh] space-y-2 overflow-y-auto pr-0.5 lg:max-h-[590px]">
              {visibleConversations.length === 0 ? (
                <div className="rounded-[22px] border border-dashed border-line bg-raised/50 px-4 py-8 text-center">
                  <p className="font-display text-sm font-bold text-foreground">
                    No hay chats en este filtro
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    Prueba con otro filtro o borra el texto de búsqueda.
                  </p>
                </div>
              ) : (
                visibleConversations.map((conv) => {
                  const isSelected = conv.id === selectedId
                  const avatarColor = avatarColorFor(conv.contact.id || conv.contact.phone)
                  return (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => void handleSelectConversation(conv.id)}
                      className={`bz-press flex min-h-11 w-full cursor-pointer items-start gap-3 rounded-[22px] border p-3 text-left transition-colors ${
                        isSelected
                          ? 'border-accent/60 bg-raised'
                          : 'border-transparent bg-raised/45 hover:border-line hover:bg-raised'
                      }`}
                    >
                      <span
                        className="bz-tint relative grid size-12 shrink-0 place-items-center rounded-[18px] font-display text-sm font-extrabold"
                        style={{ '--c': avatarColor } as CSSProperties}
                        aria-hidden
                      >
                        {contactInitials(conv.contact)}
                        {conv.needsHuman && !conv.contact.optedOut && (
                          <span className="absolute -right-1 -top-1 size-3 rounded-full bg-pink ring-2 ring-surface [animation:bz-beat_1.4s_ease-in-out_infinite]" />
                        )}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="truncate font-display text-[15px] font-bold text-foreground">
                            {contactDisplayName(conv.contact)}
                          </p>
                          <span className="shrink-0 text-[11px] font-semibold text-muted">
                            {formatChatTime(conv.lastActivityAt, timezone)}
                          </span>
                        </div>

                        {conv.lastMessage ? (
                          <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted">
                            <span className="font-semibold text-foreground/80">
                              {MESSAGE_AUTHOR_LABELS[conv.lastMessage.author]}:{' '}
                            </span>
                            {conv.lastMessage.body || mediaLabel(conv.lastMessage.mediaType)}
                          </p>
                        ) : (
                          <p className="mt-0.5 text-xs text-muted">Sin mensajes todavía</p>
                        )}

                        <div className="mt-2 flex flex-wrap gap-1.5">
                          <ChannelPill channel={conv.channel} />
                          {conv.contact.optedOut ? (
                            <StatusPill color="#ff5fa2" label="Pidió baja" />
                          ) : conv.needsHuman ? (
                            <StatusPill color="#ffd36b" label="Necesita persona" />
                          ) : conv.aiEnabled ? (
                            <StatusPill color="#b9a4ff" label="Atiende la IA" />
                          ) : (
                            <StatusPill color="#eba463" label="Atiende persona" />
                          )}
                          {conv.aiAlert === 'READY_TO_CLOSE' && (
                            <StatusPill color="#d4ff3a" label="Listo para cerrar" />
                          )}
                          {conv.aiAlert === 'HANDOFF' && (
                            <StatusPill color="#ffd36b" label="Pasado a persona" />
                          )}
                        </div>
                      </div>
                    </button>
                  )
                })
              )}
            </div>
          </section>

          {/* Columna derecha: en celular ocupa pantalla completa (fixed inset-0 z-50 esconde MobileNav) */}
          <section
            className={
              mobileView === 'thread'
                ? 'fixed inset-0 z-50 flex min-w-0 flex-col bg-background lg:static lg:z-auto lg:h-[700px] lg:overflow-hidden lg:rounded-[28px] lg:border lg:border-line lg:bg-surface/90'
                : 'hidden min-w-0 flex-col overflow-hidden rounded-[28px] border border-line bg-surface/90 lg:flex lg:h-[700px]'
            }
          >
            {!selectedConversation ? (
              <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
                <div
                  className="bz-tint mb-4 grid size-14 place-items-center rounded-[20px]"
                  style={{ '--c': '#eba463' } as CSSProperties}
                >
                  <MessageSquare className="size-7" aria-hidden />
                </div>
                <p className="font-display text-lg font-extrabold text-foreground">
                  Elige una conversación
                </p>
                <p className="mt-1 max-w-sm text-sm text-muted">
                  Selecciona un chat de la lista para leer el historial completo y responder.
                </p>
              </div>
            ) : (
              <>
                {/* Encabezado del chat */}
                <div className="shrink-0 border-b border-line bg-surface/95 px-3.5 py-3 sm:px-5 sm:py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setMobileView('list')}
                        aria-label="Volver a la lista de chats"
                        className="bz-press inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line bg-raised text-foreground lg:hidden"
                      >
                        <ArrowLeft className="size-5" aria-hidden />
                      </button>

                      <span
                        className="bz-tint grid size-11 shrink-0 place-items-center rounded-[16px] font-display text-sm font-extrabold"
                        style={{ '--c': selectedAvatarColor } as CSSProperties}
                        aria-hidden
                      >
                        {contactInitials(selectedConversation.contact)}
                      </span>

                      <div className="min-w-0">
                        <h2 className="truncate font-display text-lg font-extrabold leading-tight text-foreground">
                          {contactDisplayName(selectedConversation.contact)}
                        </h2>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                          <ChannelPill channel={selectedConversation.channel} />
                          <span className="truncate font-mono text-[11px]">
                            {contactHandleLabel(selectedConversation.contact)}
                          </span>
                          <span className="rounded-full bg-raised px-2 py-0.5 text-[11px] font-semibold text-foreground">
                            {CONTACT_STAGE_LABELS[selectedConversation.contact.stage]}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {canEdit &&
                        !selectedConversation.contact.optedOut &&
                        (selectedConversation.aiEnabled ? (
                          <button
                            type="button"
                            disabled={togglingAi}
                            onClick={() => void handleToggleAi(false)}
                            className="bz-press inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-line bg-raised px-4 text-xs font-bold text-foreground disabled:opacity-50"
                          >
                            <Hand className="size-4 text-accent" aria-hidden />
                            Pausar IA
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={togglingAi}
                            onClick={() => void handleToggleAi(true)}
                            className="bz-press inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-foreground px-4 text-xs font-extrabold text-background disabled:opacity-50"
                          >
                            <Bot className="size-4" aria-hidden />
                            Devolver a la IA
                          </button>
                        ))}
                      <Link
                        href="/dashboard/contactos"
                        className="bz-press inline-flex min-h-11 items-center rounded-full border border-line bg-surface px-3.5 text-xs font-bold text-muted hover:text-foreground"
                      >
                        Ver contactos
                      </Link>
                    </div>
                  </div>

                  {selectedConversation.contact.notes && (
                    <div className="mt-3 rounded-[18px] border border-line bg-raised/70 px-3.5 py-2 text-xs text-foreground">
                      <span className="font-bold text-muted">Notas: </span>
                      <span className="whitespace-pre-line break-words">
                        {selectedConversation.contact.notes}
                      </span>
                    </div>
                  )}
                </div>

                {/* Avisos de bloqueo */}
                {selectedConversation.contact.optedOut && (
                  <div className="shrink-0 border-b border-line bg-raised px-4 py-3">
                    <div className="flex items-start gap-2.5 text-xs sm:text-sm">
                      <span
                        className="bz-tint grid size-7 shrink-0 place-items-center rounded-full"
                        style={{ '--c': '#ff5fa2' } as CSSProperties}
                      >
                        <ShieldAlert className="size-4" aria-hidden />
                      </span>
                      <p className="font-medium text-foreground">
                        Este contacto pidió BAJA y no quiere recibir más mensajes. El envío está
                        bloqueado para respetar su decisión.
                      </p>
                    </div>
                  </div>
                )}

                {!selectedConversation.contact.optedOut &&
                  selectedConversation.channel !== 'WHATSAPP' &&
                  !selectedChannelConnected && (
                    <div className="shrink-0 border-b border-line bg-raised px-4 py-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
                        <p className="text-foreground">
                          Tu cuenta de{' '}
                          {selectedConversation.channel === 'INSTAGRAM' ? 'Instagram' : 'Messenger'}{' '}
                          no está conectada. Conéctala en Integraciones para responder desde aquí.
                        </p>
                        <Link
                          href="/dashboard/integrations"
                          className="bz-press inline-flex min-h-11 items-center rounded-full border border-line bg-surface px-4 text-xs font-bold text-foreground"
                        >
                          Ir a integraciones
                        </Link>
                      </div>
                    </div>
                  )}

                {!selectedConversation.contact.optedOut && selectedWindowExpired && (
                  <div className="shrink-0 border-b border-line bg-raised px-4 py-3">
                    <div className="flex items-start gap-2.5 text-xs sm:text-sm">
                      <span
                        className="bz-tint grid size-7 shrink-0 place-items-center rounded-full"
                        style={{ '--c': '#ffd36b' } as CSSProperties}
                      >
                        <Clock className="size-4" aria-hidden />
                      </span>
                      <p className="text-foreground">
                        Pasaron más de 24 horas desde el último mensaje de este cliente. Por reglas
                        de Meta no se puede responder hasta que vuelva a escribirte.
                      </p>
                    </div>
                  </div>
                )}

                {/* Historial de mensajes con burbujas redondeadas */}
                <div className="flex-1 space-y-3 overflow-y-auto bg-background/60 p-4">
                  {loadingMessages ? (
                    <p className="py-12 text-center text-sm text-muted">Cargando mensajes...</p>
                  ) : messages.length === 0 ? (
                    <div className="py-10 text-center">
                      <p className="font-display text-base font-bold text-foreground">
                        Aún no hay mensajes en esta conversación
                      </p>
                      <p className="mt-1 text-xs text-muted">
                        Escribe abajo para iniciar la plática como persona del equipo.
                      </p>
                    </div>
                  ) : (
                    messages.map((msg) => {
                      const content = msg.body || mediaLabel(msg.mediaType)

                      if (msg.author === 'SISTEMA') {
                        return (
                          <div key={msg.id} className="flex justify-center">
                            <div className="max-w-[90%] rounded-full border border-line bg-raised px-4 py-1.5 text-center text-xs text-muted">
                              <span className="font-bold text-foreground">Sistema: </span>
                              <span className="whitespace-pre-wrap break-words">{content}</span>
                              <span className="ml-2 opacity-75">
                                {formatMessageTimestamp(msg.createdAt, timezone)}
                              </span>
                            </div>
                          </div>
                        )
                      }

                      const isInbound = msg.author === 'CONTACTO'
                      const isAi = msg.author === 'IA'

                      return (
                        <div
                          key={msg.id}
                          className={`flex ${isInbound ? 'justify-start' : 'justify-end'}`}
                        >
                          <div
                            className={`max-w-[85%] px-4 py-3 sm:max-w-[76%] ${
                              isInbound
                                ? 'rounded-[24px] rounded-tl-[6px] border border-line bg-surface text-foreground'
                                : isAi
                                  ? 'rounded-[24px] rounded-tr-[6px] border border-line bg-tile-violet text-tile-violet-ink'
                                  : 'rounded-[24px] rounded-tr-[6px] border border-line bg-tile-teal text-tile-teal-ink'
                            }`}
                          >
                            <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold">
                              {isInbound ? (
                                <span className="text-muted">Cliente</span>
                              ) : isAi ? (
                                <span className="inline-flex items-center gap-1">
                                  <Sparkles className="size-3" aria-hidden />
                                  Vendedora IA
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1">
                                  <UserRound className="size-3" aria-hidden />
                                  Persona del equipo
                                </span>
                              )}
                              <span className="opacity-70">
                                {formatMessageTimestamp(msg.createdAt, timezone)}
                              </span>
                            </div>
                            <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
                              {content}
                            </p>
                          </div>
                        </div>
                      )
                    })
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Caja para responder como persona */}
                <form
                  onSubmit={(e) => void handleSendMessage(e)}
                  className="shrink-0 space-y-2.5 border-t border-line bg-surface p-3.5 pb-[max(14px,env(safe-area-inset-bottom))] sm:p-4"
                >
                  {feedback && (
                    <div
                      className="bz-tint rounded-[16px] px-3.5 py-2 text-xs font-semibold sm:text-sm"
                      style={
                        {
                          '--c': feedback.kind === 'error' ? '#ff5fa2' : '#5eead4',
                        } as CSSProperties
                      }
                    >
                      {feedback.text}
                    </div>
                  )}

                  {!canEdit ? (
                    <p className="text-sm text-muted">
                      Tu rol solo permite leer conversaciones. Pide acceso de edición para responder.
                    </p>
                  ) : (
                    <>
                      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end">
                        <textarea
                          value={draft}
                          onChange={(e) => setDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault()
                              if (canSendInSelected && draft.trim() && !sending) {
                                void handleSendMessage()
                              }
                            }
                          }}
                          disabled={!canSendInSelected || sending}
                          placeholder={
                            selectedConversation.contact.optedOut
                              ? 'Envío bloqueado: el contacto pidió BAJA.'
                              : selectedWindowExpired
                                ? 'Ventana de 24 horas cerrada por Meta.'
                                : !selectedChannelConnected
                                  ? 'Conecta este canal para poder responder...'
                                  : 'Escribe tu respuesta como persona del equipo...'
                          }
                          rows={2}
                          className="min-h-[54px] w-full flex-1 resize-none rounded-[22px] border border-line bg-raised px-4 py-3 text-base text-foreground placeholder:text-muted focus:border-accent focus:outline-none disabled:opacity-50 sm:text-sm"
                          aria-label="Mensaje para el cliente"
                        />
                        <button
                          type="submit"
                          disabled={!canSendInSelected || !draft.trim() || sending}
                          className="bz-press inline-flex min-h-12 w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full bg-foreground px-6 text-sm font-extrabold text-background disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto"
                        >
                          <Send className="size-4" aria-hidden />
                          {sending ? 'Enviando...' : 'Enviar'}
                        </button>
                      </div>

                      <p className="text-[11px] text-muted">
                        Al responder aquí, la vendedora IA se pausa en este chat hasta que se lo devuelvas.
                      </p>
                    </>
                  )}
                </form>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  )
}
