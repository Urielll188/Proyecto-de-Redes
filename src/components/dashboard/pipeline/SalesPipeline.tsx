'use client'

import { useMemo, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import type { ContactStage } from '@prisma/client'
import {
  ArrowLeft,
  ArrowRight,
  Ban,
  Building2,
  MessageSquare,
  RotateCcw,
  UserCheck,
  Users,
} from 'lucide-react'
import {
  CONTACT_STAGE_LABELS,
  extractAiAlert,
  needsHumanAttention,
} from '@/lib/crm/contacts'
import type { SerializedContact } from '@/components/dashboard/crm/ContactsClient'
import { formatContactHandle } from '@/lib/meta/parse'
import {
  ACTIVE_PIPELINE_STAGES,
  ALL_PIPELINE_STAGES,
  LOST_PIPELINE_STAGE,
  conversationHrefForContact,
  getNextPipelineStage,
  getPreviousPipelineStage,
  groupContactsByStage,
} from './pipeline-helpers'

interface SalesPipelineProps {
  contacts: SerializedContact[]
  canEdit: boolean
  busyId: string | null
  onChangeStage: (contact: SerializedContact, nextStage: ContactStage) => Promise<void> | void
  onEditContact?: (contact: SerializedContact) => void
}

const STAGE_COLORS: Record<ContactStage, string> = {
  NUEVO: '#eba463',
  CONTACTADO: '#b9a4ff',
  INTERESADO: '#ffd36b',
  NEGOCIANDO: '#7c5cff',
  CLIENTE: '#5eead4',
  PERDIDO: '#ff5fa2',
}

interface PipelineCardProps {
  contact: SerializedContact
  canEdit: boolean
  busy: boolean
  onChangeStage: (contact: SerializedContact, nextStage: ContactStage) => Promise<void> | void
  onEditContact?: (contact: SerializedContact) => void
  onDragStartContact: (contactId: string) => void
  onDragEndContact: () => void
}

function PipelineCard({
  contact,
  canEdit,
  busy,
  onChangeStage,
  onEditContact,
  onDragStartContact,
  onDragEndContact,
}: PipelineCardProps) {
  const prevStage = getPreviousPipelineStage(contact.stage)
  const nextStage = getNextPipelineStage(contact.stage)
  const isLost = contact.stage === LOST_PIPELINE_STAGE
  const aiAlert = extractAiAlert(contact.notes)
  const needsHuman = needsHumanAttention({
    aiEnabled: contact.aiEnabled,
    lastMessageDirection: contact.lastMessage?.direction ?? null,
  })
  const title = contact.name || contact.companyName || formatContactHandle(contact.phone)

  return (
    <article
      draggable={canEdit && !busy}
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', contact.id)
        e.dataTransfer.effectAllowed = 'move'
        onDragStartContact(contact.id)
      }}
      onDragEnd={onDragEndContact}
      className="space-y-3 rounded-[22px] border border-line bg-raised p-3.5 transition-colors hover:border-accent/50"
    >
      <div className="min-w-0 space-y-1">
        <div className="flex items-start justify-between gap-2">
          <h3 className="min-w-0 break-words font-display text-[15px] font-extrabold text-foreground">
            {title}
          </h3>
          {canEdit && onEditContact && (
            <button
              type="button"
              onClick={() => onEditContact(contact)}
              className="bz-press shrink-0 cursor-pointer rounded-full border border-line bg-surface px-2.5 py-1 text-xs font-bold text-muted hover:text-foreground"
            >
              Editar
            </button>
          )}
        </div>

        {contact.companyName && contact.name && (
          <p className="inline-flex items-center gap-1 break-words text-xs text-muted">
            <Building2 className="size-3 shrink-0" aria-hidden />
            {contact.companyName}
          </p>
        )}

        <p className="font-mono text-xs text-muted">{formatContactHandle(contact.phone)}</p>
      </div>

      {/* Avisos de estado */}
      <div className="flex flex-wrap gap-1.5">
        {contact.optedOut && (
          <span
            className="bz-tint rounded-full px-2.5 py-0.5 text-[11px] font-bold"
            style={{ '--c': '#ff5fa2' } as CSSProperties}
          >
            Pidió baja
          </span>
        )}
        {needsHuman && (
          <span
            className="bz-tint rounded-full px-2.5 py-0.5 text-[11px] font-bold"
            style={{ '--c': '#ffd36b' } as CSSProperties}
          >
            Necesita persona
          </span>
        )}
        {aiAlert === 'READY_TO_CLOSE' && (
          <span
            className="bz-tint rounded-full px-2.5 py-0.5 text-[11px] font-bold"
            style={{ '--c': '#d4ff3a' } as CSSProperties}
          >
            Listo para cerrar
          </span>
        )}
        {aiAlert === 'HANDOFF' && (
          <span
            className="bz-tint rounded-full px-2.5 py-0.5 text-[11px] font-bold"
            style={{ '--c': '#b9a4ff' } as CSSProperties}
          >
            Pasado a persona
          </span>
        )}
        {contact.assignedTo && (
          <span className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2.5 py-0.5 text-[11px] font-semibold text-foreground">
            <UserCheck className="size-3 text-accent" aria-hidden />
            {contact.assignedTo.user.name || contact.assignedTo.user.email}
          </span>
        )}
      </div>

      {contact.lastMessage?.body ? (
        <p className="line-clamp-2 break-words text-xs text-foreground/85">
          {contact.lastMessage.body}
        </p>
      ) : contact.notes ? (
        <p className="line-clamp-2 break-words text-xs text-muted">{contact.notes}</p>
      ) : null}

      {/* Enlace directo a su conversación */}
      <Link
        href={conversationHrefForContact(contact.id)}
        className="bz-press inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-line bg-surface px-3.5 text-xs font-bold text-foreground"
      >
        <MessageSquare className="size-4 shrink-0 text-accent" aria-hidden />
        Ver conversación
      </Link>

      {/* Controles de etapa */}
      {canEdit && (
        <div className="space-y-2 border-t border-line pt-2.5">
          {isLost ? (
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void onChangeStage(contact, 'INTERESADO')}
                className="bz-press inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full bg-foreground px-3.5 text-xs font-extrabold text-background disabled:opacity-40"
              >
                <RotateCcw className="size-3.5 shrink-0" aria-hidden />
                Volver a Interesado
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void onChangeStage(contact, 'NUEVO')}
                className="bz-press inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-full border border-line bg-surface px-3.5 text-xs font-bold text-foreground disabled:opacity-40"
              >
                Volver a Nuevo
              </button>
            </div>
          ) : (
            <>
              {nextStage && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onChangeStage(contact, nextStage)}
                  className="bz-press inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full bg-foreground px-3.5 text-xs font-extrabold text-background disabled:opacity-40"
                >
                  <span>Pasar a {CONTACT_STAGE_LABELS[nextStage]}</span>
                  <ArrowRight className="size-3.5 shrink-0" aria-hidden />
                </button>
              )}

              <div className="flex flex-col gap-2 sm:flex-row">
                {prevStage && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void onChangeStage(contact, prevStage)}
                    className="bz-press inline-flex min-h-11 w-full flex-1 cursor-pointer items-center justify-center gap-1 rounded-full border border-line bg-surface px-3 text-xs font-bold text-foreground disabled:opacity-40"
                  >
                    <ArrowLeft className="size-3.5 shrink-0" aria-hidden />
                    {CONTACT_STAGE_LABELS[prevStage]}
                  </button>
                )}

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onChangeStage(contact, LOST_PIPELINE_STAGE)}
                  className="bz-tint bz-press inline-flex min-h-11 w-full flex-1 cursor-pointer items-center justify-center gap-1 rounded-full px-3 text-xs font-bold disabled:opacity-40"
                  style={{ '--c': '#ff5fa2' } as CSSProperties}
                >
                  <Ban className="size-3.5 shrink-0" aria-hidden />
                  Perdido
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </article>
  )
}

export function SalesPipeline({
  contacts,
  canEdit,
  busyId,
  onChangeStage,
  onEditContact,
}: SalesPipelineProps) {
  const [mobileStage, setMobileStage] = useState<ContactStage>('NUEVO')
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [dragOverStage, setDragOverStage] = useState<ContactStage | null>(null)

  const grouped = useMemo(() => groupContactsByStage(contacts), [contacts])

  const handleDropOnStage = (targetStage: ContactStage, event: React.DragEvent) => {
    event.preventDefault()
    const contactId = event.dataTransfer.getData('text/plain') || draggingId
    setDraggingId(null)
    setDragOverStage(null)
    if (!canEdit || !contactId) return
    const contact = contacts.find((c) => c.id === contactId)
    if (!contact || contact.stage === targetStage) return
    void onChangeStage(contact, targetStage)
  }

  if (contacts.length === 0) {
    return (
      <section className="bz-enter rounded-[28px] border border-dashed border-line bg-surface/90 px-6 py-12 text-center">
        <div
          className="bz-tint mx-auto mb-3 grid size-12 place-items-center rounded-[18px]"
          style={{ '--c': '#b9a4ff' } as CSSProperties}
        >
          <Users className="size-6" aria-hidden />
        </div>
        <p className="font-display text-lg font-extrabold text-foreground">
          Todavía no hay contactos en el embudo
        </p>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-muted">
          Agrega un contacto o espera a que alguien te escriba por WhatsApp para moverlo por cada etapa de venta.
        </p>
      </section>
    )
  }

  const mobileContacts = grouped[mobileStage]
  const lostContacts = grouped[LOST_PIPELINE_STAGE]

  return (
    <div className="space-y-6">
      {/* Vista móvil (< lg): una columna a la vez con pestañas */}
      <div className="space-y-4 lg:hidden">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {ALL_PIPELINE_STAGES.map((stage) => {
            const active = mobileStage === stage
            const count = grouped[stage].length
            return (
              <button
                key={stage}
                type="button"
                onClick={() => setMobileStage(stage)}
                className={`bz-press flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-full border px-3.5 text-left text-xs font-bold transition-colors ${
                  active
                    ? 'border-transparent bg-foreground text-background'
                    : 'border-line bg-surface text-muted hover:text-foreground'
                }`}
              >
                <span className="truncate">{CONTACT_STAGE_LABELS[stage]}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                    active ? 'bg-background/20 text-background' : 'bg-raised text-foreground'
                  }`}
                >
                  {count}
                </span>
              </button>
            )
          })}
        </div>

        <section className="space-y-3 rounded-[28px] border border-line bg-surface/90 p-[18px]">
          <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
            <h2 className="font-display text-xl font-extrabold text-foreground">
              {CONTACT_STAGE_LABELS[mobileStage]}
            </h2>
            <span
              className="bz-tint rounded-full px-3 py-1 text-xs font-bold"
              style={{ '--c': STAGE_COLORS[mobileStage] } as CSSProperties}
            >
              {mobileContacts.length} {mobileContacts.length === 1 ? 'contacto' : 'contactos'}
            </span>
          </div>

          {mobileContacts.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted">
              No hay contactos en {CONTACT_STAGE_LABELS[mobileStage]}.
            </p>
          ) : (
            <div className="bz-stagger space-y-3">
              {mobileContacts.map((contact) => (
                <PipelineCard
                  key={contact.id}
                  contact={contact}
                  canEdit={canEdit}
                  busy={busyId === contact.id}
                  onChangeStage={onChangeStage}
                  onEditContact={onEditContact}
                  onDragStartContact={setDraggingId}
                  onDragEndContact={() => {
                    setDraggingId(null)
                    setDragOverStage(null)
                  }}
                />
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Vista escritorio (>= lg): 5 columnas activas + Perdidos aparte */}
      <div className="hidden space-y-6 lg:block">
        <div className="overflow-x-auto pb-2">
          <div className="grid min-w-[980px] grid-cols-5 gap-3">
            {ACTIVE_PIPELINE_STAGES.map((stage) => {
              const items = grouped[stage]
              const isDropTarget = dragOverStage === stage
              return (
                <section
                  key={stage}
                  onDragOver={(e) => {
                    if (!canEdit) return
                    e.preventDefault()
                    setDragOverStage(stage)
                  }}
                  onDragLeave={() => {
                    if (dragOverStage === stage) setDragOverStage(null)
                  }}
                  onDrop={(e) => handleDropOnStage(stage, e)}
                  className={`flex min-h-[360px] flex-col rounded-[28px] border p-3.5 transition-colors ${
                    isDropTarget ? 'border-accent bg-raised' : 'border-line bg-surface/90'
                  }`}
                >
                  <div className="mb-3 flex items-center justify-between gap-2 border-b border-line pb-2.5">
                    <h2 className="truncate font-display text-base font-extrabold text-foreground">
                      {CONTACT_STAGE_LABELS[stage]}
                    </h2>
                    <span
                      className="bz-tint rounded-full px-2.5 py-0.5 text-xs font-extrabold"
                      style={{ '--c': STAGE_COLORS[stage] } as CSSProperties}
                    >
                      {items.length}
                    </span>
                  </div>

                  <div className="flex-1 space-y-3">
                    {items.length === 0 ? (
                      <div className="rounded-[18px] border border-dashed border-line px-3 py-6 text-center text-xs text-muted">
                        Sin contactos
                      </div>
                    ) : (
                      items.map((contact) => (
                        <PipelineCard
                          key={contact.id}
                          contact={contact}
                          canEdit={canEdit}
                          busy={busyId === contact.id}
                          onChangeStage={onChangeStage}
                          onEditContact={onEditContact}
                          onDragStartContact={setDraggingId}
                          onDragEndContact={() => {
                            setDraggingId(null)
                            setDragOverStage(null)
                          }}
                        />
                      ))
                    )}
                  </div>
                </section>
              )
            })}
          </div>
        </div>

        {/* Sección Perdido aparte */}
        <section
          onDragOver={(e) => {
            if (!canEdit) return
            e.preventDefault()
            setDragOverStage(LOST_PIPELINE_STAGE)
          }}
          onDragLeave={() => {
            if (dragOverStage === LOST_PIPELINE_STAGE) setDragOverStage(null)
          }}
          onDrop={(e) => handleDropOnStage(LOST_PIPELINE_STAGE, e)}
          className={`rounded-[28px] border p-5 transition-colors ${
            dragOverStage === LOST_PIPELINE_STAGE
              ? 'border-accent bg-raised'
              : 'border-line bg-surface/90'
          }`}
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
            <div>
              <h2 className="font-display text-xl font-extrabold text-foreground">Perdidos</h2>
              <p className="text-xs text-muted">
                Contactos que no avanzaron por ahora. Puedes reactivarlos cuando vuelvan a preguntar.
              </p>
            </div>
            <span
              className="bz-tint rounded-full px-3 py-1 text-xs font-bold"
              style={{ '--c': STAGE_COLORS.PERDIDO } as CSSProperties}
            >
              {lostContacts.length} {lostContacts.length === 1 ? 'perdido' : 'perdidos'}
            </span>
          </div>

          {lostContacts.length === 0 ? (
            <p className="py-4 text-sm text-muted">No hay contactos marcados como perdidos.</p>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {lostContacts.map((contact) => (
                <PipelineCard
                  key={contact.id}
                  contact={contact}
                  canEdit={canEdit}
                  busy={busyId === contact.id}
                  onChangeStage={onChangeStage}
                  onEditContact={onEditContact}
                  onDragStartContact={setDraggingId}
                  onDragEndContact={() => {
                    setDraggingId(null)
                    setDragOverStage(null)
                  }}
                />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
