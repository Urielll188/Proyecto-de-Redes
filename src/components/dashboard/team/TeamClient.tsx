'use client'

import React, { useState } from 'react'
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

const ROLE_BADGE_CLASS: Record<MemberRole, string> = {
  OWNER: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  ADMIN: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  SELLER: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  OPERATOR: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
}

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
    <div className="space-y-8 pb-10">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-400">
          Equipo y permisos
        </p>
        <h1 className="text-2xl sm:text-3xl font-bold text-white mt-1">
          Equipo de {businessName}
        </h1>
        <p className="text-sm text-zinc-400 mt-1">
          Invita vendedores, operadores o administradores. Cada persona accede solo a los módulos que le corresponden.
        </p>
      </div>

      {/* Formulario para invitar */}
      {canManage && (
        <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <UserPlus className="w-5 h-5 text-cyan-400" />
            <h2 className="text-base font-semibold text-white">Invitar a alguien al equipo</h2>
          </div>

          <form onSubmit={handleCreateInvite} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-6 relative">
              <Mail className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="correo@ejemplo.com"
                className="w-full rounded-xl bg-black/40 border border-white/15 pl-10 pr-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-cyan-400/60"
              />
            </div>
            <div className="sm:col-span-3">
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as MemberRole)}
                className="w-full rounded-xl bg-black/60 border border-white/15 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400/60"
              >
                {assignableRoles.map((role) => (
                  <option key={role} value={role} className="bg-zinc-900">
                    {ROLE_LABELS[role]}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={creatingInvite}
                className="w-full h-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
              >
                {creatingInvite ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Link2 className="w-4 h-4" />
                )}
                Generar enlace
              </button>
            </div>
          </form>

          {lastCreatedLink && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-2">
              <p className="text-xs font-semibold text-emerald-300">
                Enlace de un solo uso para {lastCreatedLink.email} (guárdalo ahora, solo guardamos su hash seguro):
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  readOnly
                  value={lastCreatedLink.url}
                  onFocus={(e) => e.currentTarget.select()}
                  className="flex-1 rounded-lg bg-black/50 border border-emerald-500/30 px-3 py-2 text-xs text-zinc-200 font-mono"
                />
                <button
                  type="button"
                  onClick={copyInviteUrl}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold cursor-pointer shrink-0"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedLink ? 'Copiado' : 'Copiar enlace'}
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Miembros activos */}
      <section className="rounded-2xl border border-white/10 bg-white/[0.03] overflow-hidden">
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-cyan-400" />
            <h2 className="text-base font-semibold text-white">
              Miembros activos ({members.length})
            </h2>
          </div>
          <span className="text-xs text-zinc-400 flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-zinc-500" />
            Tu rol: <strong className="text-zinc-200">{ROLE_LABELS[currentRole]}</strong>
          </span>
        </div>

        <div className="divide-y divide-white/10">
          {members.map((member) => {
            const isSelf = member.userId === currentUserId
            const isLastOwner = member.role === 'OWNER' && ownerCount <= 1
            const canEditTarget = canManage && canAssignRole(currentRole, member.role)
            const initial = (member.user.name || member.user.email).charAt(0).toUpperCase()

            return (
              <div
                key={member.id}
                className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-white/10 border border-white/15 flex items-center justify-center font-bold text-sm text-cyan-300 shrink-0">
                    {initial}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold text-white truncate">
                        {member.user.name || member.user.email.split('@')[0]}
                      </p>
                      {isSelf && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-zinc-300">
                          Tú
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-zinc-400 truncate">{member.user.email}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  {canEditTarget && !isLastOwner ? (
                    <select
                      value={member.role}
                      disabled={busyId === member.id}
                      onChange={(e) => handleChangeRole(member, e.target.value as MemberRole)}
                      className="rounded-lg bg-black/60 border border-white/15 px-2.5 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-cyan-400/60"
                    >
                      {assignableRoles.map((r) => (
                        <option key={r} value={r} className="bg-zinc-900">
                          {ROLE_LABELS[r]}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span
                      className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${ROLE_BADGE_CLASS[member.role]}`}
                    >
                      {ROLE_LABELS[member.role]}
                    </span>
                  )}

                  {canEditTarget && !isSelf && !isLastOwner && (
                    <button
                      type="button"
                      disabled={busyId === member.id}
                      onClick={() => handleRemoveMember(member)}
                      className="p-2 rounded-lg text-zinc-400 hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer disabled:opacity-50"
                      title="Quitar del negocio"
                    >
                      {busyId === member.id ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Trash2 className="w-4 h-4" />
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
        <section className="rounded-2xl border border-white/10 bg-white/[0.03] overflow-hidden">
          <div className="px-6 py-4 border-b border-white/10 flex items-center gap-2.5">
            <Clock className="w-5 h-5 text-amber-400" />
            <h2 className="text-base font-semibold text-white">
              Invitaciones pendientes ({invites.length})
            </h2>
          </div>

          {invites.length === 0 ? (
            <p className="px-6 py-6 text-sm text-zinc-500">
              No hay invitaciones pendientes en este momento.
            </p>
          ) : (
            <div className="divide-y divide-white/10">
              {invites.map((invite) => (
                <div
                  key={invite.id}
                  className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-medium text-white">{invite.email}</p>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Expira el {new Date(invite.expiresAt).toLocaleDateString('es-MX')}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${ROLE_BADGE_CLASS[invite.role]}`}
                    >
                      {ROLE_LABELS[invite.role]}
                    </span>
                    <button
                      type="button"
                      disabled={busyId === invite.id}
                      onClick={() => handleRevokeInvite(invite)}
                      className="text-xs text-red-400 hover:text-red-300 px-3 py-1.5 rounded-lg border border-red-500/30 hover:bg-red-500/10 transition-colors cursor-pointer disabled:opacity-50"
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
