'use client'

import React, { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import type { ContactSource, ContactStage, MessageAuthor, MessageDirection } from '@prisma/client'
import {
  Ban,
  Bot,
  Building2,
  Edit3,
  Hand,
  Loader2,
  MapPin,
  MessageSquare,
  Phone,
  Plus,
  Search,
  Tag,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react'
import {
  CONTACT_SOURCE_LABELS,
  CONTACT_STAGE_LABELS,
  CONTACT_STAGES,
  extractAiAlert,
  MESSAGE_AUTHOR_LABELS,
  needsHumanAttention,
} from '@/lib/crm/contacts'

export interface SerializedContact {
  id: string
  phone: string
  name: string | null
  companyName: string | null
  address: string | null
  area: string | null
  source: ContactSource
  stage: ContactStage
  tags: string[]
  notes: string | null
  optedOut: boolean
  optedOutAt: string | null
  lastInboundAt: string | null
  lastOutboundAt: string | null
  assignedToId: string | null
  assignedTo: {
    id: string
    user: { name: string | null; email: string }
  } | null
  aiEnabled: boolean | null
  lastMessage: {
    direction: MessageDirection
    author: MessageAuthor
    body: string | null
    createdAt: string
  } | null
  _count: {
    conversations: number
    orders: number
    appointments: number
  }
  updatedAt: string
}

export interface AssigneeOption {
  id: string
  label: string
}

interface ContactsClientProps {
  businessName: string
  canEdit: boolean
  members: AssigneeOption[]
  initialContacts: SerializedContact[]
}

const STAGE_STYLE: Record<ContactStage, string> = {
  NUEVO: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  CONTACTADO: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  INTERESADO: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  NEGOCIANDO: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
  CLIENTE: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  PERDIDO: 'bg-zinc-700/40 text-zinc-400 border-zinc-600/40',
}

interface ContactFormState {
  id?: string
  phone: string
  name: string
  companyName: string
  area: string
  address: string
  stage: ContactStage
  tagsText: string
  notes: string
  assignedToId: string
  optedOut: boolean
}

export function ContactsClient({
  businessName,
  canEdit,
  members,
  initialContacts,
}: ContactsClientProps) {
  const router = useRouter()
  const [contacts, setContacts] = useState<SerializedContact[]>(initialContacts)
  const [search, setSearch] = useState('')
  const [stageFilter, setStageFilter] = useState<ContactStage | 'ALL'>('ALL')
  const [sourceFilter, setSourceFilter] = useState<ContactSource | 'ALL'>('ALL')
  const [onlyOptedOut, setOnlyOptedOut] = useState(false)
  const [onlyNeedsHuman, setOnlyNeedsHuman] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [saving, setSaving] = useState(false)

  const emptyForm = (): ContactFormState => ({
    phone: '',
    name: '',
    companyName: '',
    area: '',
    address: '',
    stage: 'NUEVO',
    tagsText: '',
    notes: '',
    assignedToId: '',
    optedOut: false,
  })
  const [form, setForm] = useState<ContactFormState>(emptyForm)

  const countsByStage = useMemo(() => {
    const map: Record<ContactStage, number> = {
      NUEVO: 0,
      CONTACTADO: 0,
      INTERESADO: 0,
      NEGOCIANDO: 0,
      CLIENTE: 0,
      PERDIDO: 0,
    }
    for (const c of contacts) map[c.stage]++
    return map
  }, [contacts])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const qDigits = q.replace(/\D/g, '')
    return contacts.filter((c) => {
      if (stageFilter !== 'ALL' && c.stage !== stageFilter) return false
      if (sourceFilter !== 'ALL' && c.source !== sourceFilter) return false
      if (onlyOptedOut && !c.optedOut) return false
      if (
        onlyNeedsHuman &&
        !needsHumanAttention({
          aiEnabled: c.aiEnabled,
          lastMessageDirection: c.lastMessage?.direction ?? null,
        })
      ) {
        return false
      }
      if (!q) return true
      return (
        (c.name || '').toLowerCase().includes(q) ||
        (c.companyName || '').toLowerCase().includes(q) ||
        (c.area || '').toLowerCase().includes(q) ||
        (c.notes || '').toLowerCase().includes(q) ||
        c.tags.some((t) => t.toLowerCase().includes(q)) ||
        (qDigits.length >= 3 && c.phone.includes(qDigits)) ||
        c.phone.includes(q)
      )
    })
  }, [contacts, search, stageFilter, sourceFilter, onlyOptedOut, onlyNeedsHuman])

  const openCreate = () => {
    setForm(emptyForm())
    setModalOpen(true)
  }

  const openEdit = (c: SerializedContact) => {
    setForm({
      id: c.id,
      phone: c.phone,
      name: c.name || '',
      companyName: c.companyName || '',
      area: c.area || '',
      address: c.address || '',
      stage: c.stage,
      tagsText: c.tags.join(', '),
      notes: c.notes || '',
      assignedToId: c.assignedToId || '',
      optedOut: c.optedOut,
    })
    setModalOpen(true)
  }

  const handleStageQuickChange = async (contact: SerializedContact, nextStage: ContactStage) => {
    if (contact.stage === nextStage) return
    setBusyId(contact.id)
    try {
      const res = await fetch(`/api/contacts/${contact.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stage: nextStage }),
      })
      const data = await res.json()
      if (!res.ok || !data.ok) {
        toast.error(data.error || 'No se pudo cambiar la etapa.')
        return
      }
      setContacts((prev) =>
        prev.map((c) => (c.id === contact.id ? { ...c, stage: nextStage } : c))
      )
      toast.success(`Etapa actualizada a ${CONTACT_STAGE_LABELS[nextStage]}.`)
    } catch {
      toast.error('Error de conexión.')
    } finally {
      setBusyId(null)
    }
  }

  const handleToggleAi = async (contact: SerializedContact) => {
    if (contact.aiEnabled === null) return
    const nextAi = !contact.aiEnabled
    setBusyId(contact.id)
    try {
      const res = await fetch(`/api/contacts/${contact.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ aiEnabled: nextAi }),
      })
      const data = await res.json()
      if (!res.ok || !data.ok) {
        toast.error(data.error || 'No se pudo cambiar el modo de atención.')
        return
      }
      setContacts((prev) =>
        prev.map((c) => (c.id === contact.id ? { ...c, aiEnabled: nextAi } : c))
      )
      toast.success(
        nextAi ? 'Vendedora IA reactivada para este contacto.' : 'Chat pausado para atención humana.'
      )
    } catch {
      toast.error('Error de conexión.')
    } finally {
      setBusyId(null)
    }
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const tags = form.tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)

      const isEdit = Boolean(form.id)
      const payload = isEdit
        ? {
            name: form.name.trim() || null,
            companyName: form.companyName.trim() || null,
            area: form.area.trim() || null,
            address: form.address.trim() || null,
            stage: form.stage,
            tags,
            notes: form.notes.trim() || null,
            assignedToId: form.assignedToId || null,
            optedOut: form.optedOut,
          }
        : {
            phone: form.phone,
            name: form.name.trim() || null,
            companyName: form.companyName.trim() || null,
            area: form.area.trim() || null,
            address: form.address.trim() || null,
            stage: form.stage,
            tags,
            notes: form.notes.trim() || null,
            assignedToId: form.assignedToId || null,
          }

      const res = await fetch(isEdit ? `/api/contacts/${form.id}` : '/api/contacts', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok || !data.ok) {
        toast.error(data.error || 'No se pudo guardar el contacto.')
        return
      }

      const latestConv = Array.isArray(data.contact.conversations)
        ? data.contact.conversations[0]
        : null
      const latestMsg = Array.isArray(latestConv?.messages) ? latestConv.messages[0] : null
      const saved: SerializedContact = {
        ...data.contact,
        aiEnabled: latestConv ? latestConv.aiEnabled : null,
        lastMessage: latestMsg
          ? {
              direction: latestMsg.direction,
              author: latestMsg.author,
              body: latestMsg.body ?? null,
              createdAt: latestMsg.createdAt,
            }
          : null,
      }
      setContacts((prev) =>
        isEdit ? prev.map((c) => (c.id === saved.id ? saved : c)) : [saved, ...prev]
      )
      setModalOpen(false)
      toast.success(isEdit ? 'Contacto actualizado.' : 'Contacto registrado.')
      router.refresh()
    } catch {
      toast.error('Error de conexión al guardar.')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (contact: SerializedContact) => {
    const label = contact.name || contact.companyName || `+${contact.phone}`
    if (!window.confirm(`¿Eliminar a ${label} del CRM?`)) return
    setBusyId(contact.id)
    try {
      const res = await fetch(`/api/contacts/${contact.id}`, { method: 'DELETE' })
      const data = await res.json()
      if (!res.ok || !data.ok) {
        toast.error(data.error || 'No se pudo eliminar.')
        return
      }
      setContacts((prev) => prev.filter((c) => c.id !== contact.id))
      toast.success('Contacto eliminado.')
      router.refresh()
    } catch {
      toast.error('Error de conexión.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-400">
            CRM de {businessName}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-white mt-1">
            Contactos y prospectos
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Leads entrantes por WhatsApp, prospectos del Cazador y clientes registrados manualmente.
          </p>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-sm font-semibold shadow-lg shadow-cyan-500/20 cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            Nuevo contacto
          </button>
        )}
      </div>

      {/* Pipeline KPIs por etapa */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2.5">
        <button
          type="button"
          onClick={() => setStageFilter('ALL')}
          className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
            stageFilter === 'ALL'
              ? 'bg-cyan-500/15 border-cyan-500/40'
              : 'bg-white/[0.03] border-white/10 hover:border-white/20'
          }`}
        >
          <p className="text-[11px] text-zinc-400">Todos</p>
          <p className="text-xl font-black text-white mt-0.5">{contacts.length}</p>
        </button>

        {CONTACT_STAGES.map((stage) => (
          <button
            key={stage}
            type="button"
            onClick={() => setStageFilter(stageFilter === stage ? 'ALL' : stage)}
            className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
              stageFilter === stage
                ? 'bg-cyan-500/15 border-cyan-500/40'
                : 'bg-white/[0.03] border-white/10 hover:border-white/20'
            }`}
          >
            <p className="text-[11px] text-zinc-400 truncate">{CONTACT_STAGE_LABELS[stage]}</p>
            <p className="text-xl font-black text-white mt-0.5">{countsByStage[stage]}</p>
          </button>
        ))}
      </div>

      {/* Barra de búsqueda y filtros */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nombre, negocio, teléfono, zona o etiqueta..."
            className="w-full rounded-xl bg-white/[0.03] border border-white/10 pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-cyan-400/60"
          />
        </div>
        <select
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value as ContactSource | 'ALL')}
          className="rounded-xl bg-black/60 border border-white/15 px-3.5 py-2.5 text-xs text-zinc-200 focus:outline-none focus:border-cyan-400/60"
        >
          <option value="ALL" className="bg-zinc-900">
            Todos los orígenes
          </option>
          <option value="ENTRANTE" className="bg-zinc-900">
            WhatsApp entrante
          </option>
          <option value="CAZADOR" className="bg-zinc-900">
            Cazador
          </option>
          <option value="MANUAL" className="bg-zinc-900">
            Manual
          </option>
        </select>
        <button
          type="button"
          onClick={() => setOnlyNeedsHuman((v) => !v)}
          className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
            onlyNeedsHuman
              ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
              : 'bg-white/[0.03] border-white/10 text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Hand className="w-3.5 h-3.5" />
          Requieren persona (
          {
            contacts.filter((c) =>
              needsHumanAttention({
                aiEnabled: c.aiEnabled,
                lastMessageDirection: c.lastMessage?.direction ?? null,
              })
            ).length
          }
          )
        </button>
        <button
          type="button"
          onClick={() => setOnlyOptedOut((v) => !v)}
          className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
            onlyOptedOut
              ? 'bg-red-500/15 border-red-500/40 text-red-300'
              : 'bg-white/[0.03] border-white/10 text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Ban className="w-3.5 h-3.5" />
          BAJA ({contacts.filter((c) => c.optedOut).length})
        </button>
      </div>

      {/* Lista de contactos */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] p-12 text-center space-y-3">
          <Users className="w-10 h-10 text-zinc-600 mx-auto" />
          <p className="text-base font-semibold text-white">
            {contacts.length === 0 ? 'Todavía no hay contactos en este negocio' : 'Sin coincidencias'}
          </p>
          <p className="text-xs text-zinc-400 max-w-md mx-auto">
            En cuanto alguien escriba a tu WhatsApp conectado o agregues un cliente manualmente, aparecerá aquí con su historial y etapa.
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border border-white/10 bg-white/[0.02] divide-y divide-white/10 overflow-hidden">
          {filtered.map((contact) => (
            <div
              key={contact.id}
              className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-white/[0.02] transition-colors"
            >
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-sm font-bold text-white truncate">
                    {contact.name || contact.companyName || `+${contact.phone}`}
                  </h2>
                  {contact.companyName && contact.name && (
                    <span className="inline-flex items-center gap-1 text-xs text-zinc-400">
                      <Building2 className="w-3 h-3" />
                      {contact.companyName}
                    </span>
                  )}
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-zinc-300">
                    {CONTACT_SOURCE_LABELS[contact.source]}
                  </span>
                  {contact.optedOut && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-500/20 text-red-300 border border-red-500/35">
                      <Ban className="w-3 h-3" />
                      BAJA — No escribir
                    </span>
                  )}
                  {needsHumanAttention({
                    aiEnabled: contact.aiEnabled,
                    lastMessageDirection: contact.lastMessage?.direction ?? null,
                  }) ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/25 text-amber-200 border border-amber-400/50">
                      <Hand className="w-3 h-3" />
                      Esperando respuesta humana
                    </span>
                  ) : contact.aiEnabled === false ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                      <Hand className="w-3 h-3" />
                      Atiende humano
                    </span>
                  ) : null}
                  {extractAiAlert(contact.notes) === 'READY_TO_CLOSE' && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                      Listo para cerrar
                    </span>
                  )}
                  {extractAiAlert(contact.notes) === 'HANDOFF' && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/40">
                      Pasado a humano
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-400">
                  <span className="inline-flex items-center gap-1 font-mono text-zinc-300">
                    <Phone className="w-3 h-3 text-emerald-400" />
                    +{contact.phone}
                  </span>
                  {contact.area && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-zinc-500" />
                      {contact.area}
                    </span>
                  )}
                  {contact.assignedTo && (
                    <span className="inline-flex items-center gap-1 text-cyan-300">
                      <UserCheck className="w-3 h-3" />
                      {contact.assignedTo.user.name || contact.assignedTo.user.email}
                    </span>
                  )}
                  {contact._count.conversations > 0 && (
                    <span className="inline-flex items-center gap-1 text-emerald-400">
                      <MessageSquare className="w-3 h-3" />
                      {contact._count.conversations} chat
                    </span>
                  )}
                </div>

                {contact.lastMessage?.body && (
                  <p className="text-xs text-zinc-300/90 line-clamp-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500 mr-1.5">
                      {MESSAGE_AUTHOR_LABELS[contact.lastMessage.author]}:
                    </span>
                    {contact.lastMessage.body}
                  </p>
                )}

                {contact.notes && (
                  <p className="text-xs text-zinc-500 line-clamp-1">{contact.notes}</p>
                )}

                {contact.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {contact.tags.map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-md bg-cyan-500/10 text-cyan-300 border border-cyan-500/20"
                      >
                        <Tag className="w-2.5 h-2.5" />
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
                {canEdit && contact.aiEnabled !== null && (
                  <button
                    type="button"
                    disabled={busyId === contact.id}
                    onClick={() => handleToggleAi(contact)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer transition-colors disabled:opacity-50 ${
                      contact.aiEnabled
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20'
                        : 'bg-amber-500/15 border-amber-500/35 text-amber-300 hover:bg-amber-500/25'
                    }`}
                    title={
                      contact.aiEnabled
                        ? 'Pausar IA y atender como humano'
                        : 'Reactivar Vendedora IA en este chat'
                    }
                  >
                    {contact.aiEnabled ? (
                      <>
                        <Bot className="w-3.5 h-3.5" />
                        IA activa
                      </>
                    ) : (
                      <>
                        <Hand className="w-3.5 h-3.5" />
                        Reactivar IA
                      </>
                    )}
                  </button>
                )}
                {canEdit ? (
                  <select
                    value={contact.stage}
                    disabled={busyId === contact.id}
                    onChange={(e) =>
                      handleStageQuickChange(contact, e.target.value as ContactStage)
                    }
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold focus:outline-none cursor-pointer ${STAGE_STYLE[contact.stage]}`}
                  >
                    {CONTACT_STAGES.map((st) => (
                      <option key={st} value={st} className="bg-zinc-900 text-zinc-100">
                        {CONTACT_STAGE_LABELS[st]}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span
                    className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${STAGE_STYLE[contact.stage]}`}
                  >
                    {CONTACT_STAGE_LABELS[contact.stage]}
                  </span>
                )}

                {canEdit && (
                  <>
                    <button
                      type="button"
                      onClick={() => openEdit(contact)}
                      className="p-2 rounded-lg text-zinc-400 hover:text-cyan-300 hover:bg-white/5 cursor-pointer"
                      title="Editar contacto"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={busyId === contact.id}
                      onClick={() => handleDelete(contact)}
                      className="p-2 rounded-lg text-zinc-400 hover:text-red-400 hover:bg-red-500/10 cursor-pointer disabled:opacity-50"
                      title="Eliminar"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Crear / Editar Contacto */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#0b0b10] p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">
                {form.id ? 'Editar contacto' : 'Nuevo contacto'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-zinc-400 hover:text-white rounded-lg hover:bg-white/5 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                  Teléfono WhatsApp (con código de país) *
                </label>
                <input
                  type="tel"
                  required
                  disabled={Boolean(form.id)}
                  value={form.phone}
                  onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                  placeholder="52 1 55 1234 5678"
                  className="w-full rounded-xl bg-black/50 border border-white/15 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400/60 disabled:opacity-50"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                    Nombre
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="Nombre del contacto"
                    className="w-full rounded-xl bg-black/50 border border-white/15 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400/60"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                    Negocio / Empresa
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={form.companyName}
                    onChange={(e) => setForm((f) => ({ ...f, companyName: e.target.value }))}
                    placeholder="Opcional"
                    className="w-full rounded-xl bg-black/50 border border-white/15 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400/60"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                    Etapa
                  </label>
                  <select
                    value={form.stage}
                    onChange={(e) => setForm((f) => ({ ...f, stage: e.target.value as ContactStage }))}
                    className="w-full rounded-xl bg-black/60 border border-white/15 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400/60"
                  >
                    {CONTACT_STAGES.map((st) => (
                      <option key={st} value={st} className="bg-zinc-900">
                        {CONTACT_STAGE_LABELS[st]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                    Responsable
                  </label>
                  <select
                    value={form.assignedToId}
                    onChange={(e) => setForm((f) => ({ ...f, assignedToId: e.target.value }))}
                    className="w-full rounded-xl bg-black/60 border border-white/15 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400/60"
                  >
                    <option value="" className="bg-zinc-900">
                      Sin asignar
                    </option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id} className="bg-zinc-900">
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                    Zona / Ciudad
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={form.area}
                    onChange={(e) => setForm((f) => ({ ...f, area: e.target.value }))}
                    placeholder="Ej. CDMX Sur"
                    className="w-full rounded-xl bg-black/50 border border-white/15 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400/60"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                    Etiquetas (coma-separadas)
                  </label>
                  <input
                    type="text"
                    value={form.tagsText}
                    onChange={(e) => setForm((f) => ({ ...f, tagsText: e.target.value }))}
                    placeholder="vip, mayoreo, urgente"
                    className="w-full rounded-xl bg-black/50 border border-white/15 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400/60"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                  Dirección
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={form.address}
                  onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                  placeholder="Opcional"
                  className="w-full rounded-xl bg-black/50 border border-white/15 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400/60"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                  Notas
                </label>
                <textarea
                  rows={3}
                  maxLength={3000}
                  value={form.notes}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                  placeholder="Contexto de la negociación, pedido o seguimiento..."
                  className="w-full rounded-xl bg-black/50 border border-white/15 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400/60 resize-none"
                />
              </div>

              {form.id && (
                <label className="flex items-center gap-2.5 text-xs text-red-300 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={form.optedOut}
                    onChange={(e) => setForm((f) => ({ ...f, optedOut: e.target.checked }))}
                    className="rounded border-red-500/40 accent-red-500"
                  />
                  Marcado como BAJA (no volver a enviar mensajes automáticos)
                </label>
              )}

              <div className="flex justify-end gap-2.5 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-white/15 text-xs font-medium text-zinc-300 hover:bg-white/5 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {form.id ? 'Guardar cambios' : 'Crear contacto'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
