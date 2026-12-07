'use client'

import React, { useState, type CSSProperties } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import type { MemberRole } from '@prisma/client'
import {
  Check,
  Clock,
  Copy,
  Link2,
  Loader2,
  Mail,
  Shield,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react'
import { canAssignRole, ROLE_LABELS } from '@/lib/business/permissions'

export interface SerializedMember {
  id: string
  userId: string
  role: MemberRole
  createdAt: string
  user: {
    id: string
    name: string | null
    email: string
    avatarUrl: string | null
  }
}

export interface SerializedInvite {
  id: string
  email: string
  role: MemberRole
  expiresAt: string
  createdAt: string
  invitedBy: {
    name: string | null
    email: string
  }
}

interface TeamClientProps {
  businessName: string
  currentUserId: string
  currentRole: MemberRole
  canManage: boolean
  initialMembers: SerializedMember[]
  initialInvites: SerializedInvite[]
}

const ALL_ROLES: MemberRole[] = ['OWNER', 'ADMIN', 'SELLER', 'OPERATOR']

const ROLE_COLORS: Record<MemberRole, string> = {
  OWNER: '#ffd36b',
  ADMIN: '#eba463',
  SELLER: '#5eead4',
  OPERATOR: '#b9a4ff',
}

const AVATAR_COLORS = ['#eba463', '#b9a4ff', '#5eead4', '#ff5fa2', '#ffd36b']

export function TeamClient({
  businessName,
  currentUserId,
  currentRole,
  canManage,
  initialMembers,
  initialInvites,
}: TeamClientProps) {
  const router = useRouter()
  const [members, setMembers] = useState<SerializedMember[]>(initialMembers)
  const [invites, setInvites] = useState<SerializedInvite[]>(initialInvites)

  const assignableRoles = ALL_ROLES.filter((r) => canAssignRole(currentRole, r))
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<MemberRole>(
    assignableRoles.includes('SELLER') ? 'SELLER' : assignableRoles[0] || 'SELLER'
  )
  const [creatingInvite, setCreatingInvite] = useState(false)
  const [lastCreatedLink, setLastCreatedLink] = useState<{ email: string; url: string } | null>(null)
  const [copiedLink, setCopiedLink] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)

  const ownerCount = members.filter((m) => m.role === 'OWNER').length

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!inviteEmail.trim()) return
    setCreatingInvite(true)
    try {
      const res = await fetch('/api/team/invites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: inviteEmail.trim(), role: inviteRole }),
      })
      const data = await res.json()
      if (!res.ok || !data.ok) {
        toast.error(data.error || 'No se pudo generar la invitación.')
        return
      }
      setLastCreatedLink({ email: data.invite.email, url: data.inviteUrl })
      setCopiedLink(false)
      setInviteEmail('')
      setInvites((prev) => [
        {
          id: data.invite.id,
          email: data.invite.email,
          role: data.invite.role,
          expiresAt: data.invite.expiresAt,
          createdAt: data.invite.createdAt,
          invitedBy: { name: 'Tú', email: '' },
        },
        ...prev.filter((i) => i.email !== data.invite.email),
      ])
      toast.success('Enlace de invitación creado. Cópialo y compártelo (solo se muestra una vez).')
      router.refresh()
    } catch {
      toast.error('Error de conexión al crear la invitación.')
    } finally {
      setCreatingInvite(false)
    }
  }

  const copyInviteUrl = async () => {
    if (!lastCreatedLink) return
    try {
      await navigator.clipboard.writeText(lastCreatedLink.url)
      setCopiedLink(true)
      toast.success('Enlace copiado al portapapeles.')
      setTimeout(() => setCopiedLink(false), 2500)
    } catch {
      toast.error('No se pudo copiar automáticamente; selecciona el texto.')
    }
  }

  const handleChangeRole = async (member: SerializedMember, nextRole: MemberRole) => {
    if (member.role === nextRole) return
    setBusyId(member.id)
    try {
      const res = await fetch(`/api/team/members/${member.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: nextRole }),
      })
      const data = await res.json()
      if (!res.ok || !data.ok) {
        toast.error(data.error || 'No se pudo cambiar el rol.')
        return
      }
      setMembers((prev) =>
        prev.map((m) => (m.id === member.id ? { ...m, role: nextRole } : m))
      )
      toast.success(`Rol actualizado a ${ROLE_LABELS[nextRole]}.`)
      router.refresh()
    } catch {
      toast.error('Error de red al actualizar rol.')
    } finally {
      setBusyId(null)
    }
  }

  const handleRemoveMember = async (member: SerializedMember) => {
    const label = member.user.name || member.user.email
    if (!window.confirm(`¿Quitar a ${label} de ${businessName}?`)) return
    setBusyId(member.id)
    try {
      const res = await fetch(`/api/team/members/${member.id}`, { method: 'DELETE' })
      const data = await res.json()
      if (!res.ok || !data.ok) {
        toast.error(data.error || 'No se pudo quitar al miembro.')
        return
      }
      setMembers((prev) => prev.filter((m) => m.id !== member.id))
      toast.success(`${label} ya no tiene acceso al negocio.`)
      router.refresh()
    } catch {
      toast.error('Error de red al eliminar miembro.')
    } finally {
      setBusyId(null)
    }
  }

  const handleRevokeInvite = async (invite: SerializedInvite) => {
    setBusyId(invite.id)
    try {
      const res = await fetch(`/api/team/invites/${invite.id}`, { method: 'DELETE' })
      const data = await res.json()
      if (!res.ok || !data.ok) {
        toast.error(data.error || 'No se pudo revocar la invitación.')
        return
      }
      setInvites((prev) => prev.filter((i) => i.id !== invite.id))
      if (lastCreatedLink?.email === invite.email) setLastCreatedLink(null)
      toast.success('Invitación revocada.')
      router.refresh()
    } catch {
      toast.error('Error de red al revocar invitación.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header className="space-y-1">
        <p className="text-sm text-muted">Equipo y permisos</p>
        <h1 className="line-clamp-2 font-display text-[clamp(26px,8vw,38px)] font-extrabold leading-tight tracking-[-0.035em] text-foreground">
          Equipo de {businessName}
        </h1>
        <p className="max-w-2xl text-sm text-muted">
          Invita vendedores, operadores o administradores. Cada persona accede solo a los módulos que le corresponden.
        </p>
      </header>

      {/* Formulario para invitar */}
      {canManage && (
        <section className="space-y-4 rounded-[28px] border border-line bg-surface/90 p-[18px] sm:p-6">
          <div className="flex items-center gap-3">
            <span
              className="bz-tint grid size-11 shrink-0 place-items-center rounded-[16px]"
              style={{ '--c': '#eba463' } as CSSProperties}
            >
              <UserPlus className="size-5" aria-hidden />
            </span>
            <h2 className="font-display text-xl font-extrabold text-foreground">
              Invitar a alguien al equipo
            </h2>
          </div>

          <form onSubmit={handleCreateInvite} className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="relative sm:col-span-6">
              <Mail
                className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted"
                aria-hidden
              />
              <input
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="correo@ejemplo.com"
                className="min-h-12 w-full rounded-full border border-line bg-raised pl-11 pr-4 text-sm text-foreground placeholder:text-muted focus:border-accent focus:outline-none"
              />
            </div>
            <div className="sm:col-span-3">
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as MemberRole)}
                aria-label="Rol de la invitación"
                className="min-h-12 w-full rounded-full border border-line bg-raised px-4 text-sm font-bold text-foreground focus:border-accent focus:outline-none"
              >
                {assignableRoles.map((role) => (
                  <option key={role} value={role}>
                    {ROLE_LABELS[role]}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={creatingInvite}
                className="bz-press inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-foreground px-5 text-sm font-extrabold text-background disabled:opacity-45"
              >
                {creatingInvite ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : (
                  <Link2 className="size-4" aria-hidden />
                )}
                Generar enlace
              </button>
            </div>
          </form>

          {lastCreatedLink && (
            <div
              className="bz-tint space-y-2.5 rounded-[22px] p-4"
              style={{ '--c': '#5eead4' } as CSSProperties}
            >
              <p className="text-xs font-bold">
                Enlace de un solo uso para {lastCreatedLink.email} (guárdalo ahora, solo guardamos su hash seguro):
              </p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  readOnly
                  value={lastCreatedLink.url}
                  onFocus={(e) => e.currentTarget.select()}
                  className="min-h-11 flex-1 rounded-full border border-line bg-surface px-4 font-mono text-xs text-foreground"
                />
                <button
                  type="button"
                  onClick={() => void copyInviteUrl()}
                  className="bz-press inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-foreground px-5 text-xs font-extrabold text-background"
                >
                  {copiedLink ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
                  {copiedLink ? 'Copiado' : 'Copiar enlace'}
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Miembros activos */}
      <section className="overflow-hidden rounded-[28px] border border-line bg-surface/90">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <Users className="size-5 text-accent" aria-hidden />
            <h2 className="font-display text-xl font-extrabold text-foreground">
              Miembros activos ({members.length})
            </h2>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-raised px-3 py-1 text-xs font-semibold text-muted">
            <Shield className="size-3.5 text-accent" aria-hidden />
            Tu rol: <strong className="text-foreground">{ROLE_LABELS[currentRole]}</strong>
          </span>
        </div>

        <div className="divide-y divide-line">
          {members.map((member, idx) => {
            const isSelf = member.userId === currentUserId
            const isLastOwner = member.role === 'OWNER' && ownerCount <= 1
            const canEditTarget = canManage && canAssignRole(currentRole, member.role)
            const initial = (member.user.name || member.user.email).charAt(0).toUpperCase()
            const avatarColor = AVATAR_COLORS[idx % AVATAR_COLORS.length]

            return (
              <div
                key={member.id}
                className="flex flex-col justify-between gap-4 px-5 py-4 sm:flex-row sm:items-center sm:px-6"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className="bz-tint grid size-11 shrink-0 place-items-center rounded-[16px] font-display text-sm font-extrabold"
                    style={{ '--c': avatarColor } as CSSProperties}
                    aria-hidden
                  >
                    {initial}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="line-clamp-2 font-display text-sm font-extrabold text-foreground">
                        {member.user.name || member.user.email.split('@')[0]}
                      </p>
                      {isSelf && (
                        <span className="rounded-full border border-line bg-raised px-2.5 py-0.5 text-xs font-bold text-muted">
                          Tú
                        </span>
                      )}
                    </div>
                    <p className="truncate text-xs text-muted">{member.user.email}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  {canEditTarget && !isLastOwner ? (
                    <select
                      value={member.role}
                      disabled={busyId === member.id}
                      onChange={(e) => void handleChangeRole(member, e.target.value as MemberRole)}
                      aria-label={`Rol de ${member.user.name || member.user.email}`}
                      className="bz-tint min-h-11 cursor-pointer rounded-full px-4 text-xs font-bold focus:outline-none"
                      style={{ '--c': ROLE_COLORS[member.role] } as CSSProperties}
                    >
                      {assignableRoles.map((r) => (
                        <option key={r} value={r} className="bg-surface text-foreground">
                          {ROLE_LABELS[r]}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span
                      className="bz-tint rounded-full px-3.5 py-1.5 text-xs font-bold"
                      style={{ '--c': ROLE_COLORS[member.role] } as CSSProperties}
                    >
                      {ROLE_LABELS[member.role]}
                    </span>
                  )}

                  {canEditTarget && !isSelf && !isLastOwner && (
                    <button
                      type="button"
                      disabled={busyId === member.id}
                      onClick={() => void handleRemoveMember(member)}
                      aria-label="Quitar del negocio"
                      className="bz-tint bz-press inline-flex size-11 cursor-pointer items-center justify-center rounded-full disabled:opacity-45"
                      style={{ '--c': '#ff5fa2' } as CSSProperties}
                    >
                      {busyId === member.id ? (
                        <Loader2 className="size-4 animate-spin" aria-hidden />
                      ) : (
                        <Trash2 className="size-4" aria-hidden />
                      )}
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* Invitaciones pendientes */}
      {canManage && (
        <section className="overflow-hidden rounded-[28px] border border-line bg-surface/90">
          <div className="flex items-center gap-2.5 border-b border-line px-5 py-4 sm:px-6">
            <Clock className="size-5 text-accent" aria-hidden />
            <h2 className="font-display text-xl font-extrabold text-foreground">
              Invitaciones pendientes ({invites.length})
            </h2>
          </div>

          {invites.length === 0 ? (
            <p className="px-5 py-6 text-sm text-muted sm:px-6">
              No hay invitaciones pendientes en este momento.
            </p>
          ) : (
            <div className="divide-y divide-line">
              {invites.map((invite) => (
                <div
                  key={invite.id}
                  className="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center sm:px-6"
                >
                  <div>
                    <p className="font-display text-sm font-bold text-foreground">{invite.email}</p>
                    <p className="mt-0.5 text-xs text-muted">
                      Expira el {new Date(invite.expiresAt).toLocaleDateString('es-MX')}
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span
                      className="bz-tint rounded-full px-3 py-1 text-xs font-bold"
                      style={{ '--c': ROLE_COLORS[invite.role] } as CSSProperties}
                    >
                      {ROLE_LABELS[invite.role]}
                    </span>
                    <button
                      type="button"
                      disabled={busyId === invite.id}
                      onClick={() => void handleRevokeInvite(invite)}
                      className="bz-tint bz-press inline-flex min-h-11 cursor-pointer items-center rounded-full px-4 text-xs font-bold disabled:opacity-45"
                      style={{ '--c': '#ff5fa2' } as CSSProperties}
                    >
                      Revocar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  )
}
