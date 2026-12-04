'use client'

import React, { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { toast } from 'sonner'
import { AlertCircle, Building2, CheckCircle2, Loader2, LogIn, ShieldCheck } from 'lucide-react'

interface AcceptInviteClientProps {
  token: string
  status: 'VALID' | 'NOT_FOUND' | 'EXPIRED' | 'ALREADY_ACCEPTED'
  businessName?: string
  roleLabel?: string
  invitedEmail?: string
  inviterName?: string
  loggedInEmail?: string | null
}

export function AcceptInviteClient({
  token,
  status,
  businessName,
  roleLabel,
  invitedEmail,
  inviterName,
  loggedInEmail,
}: AcceptInviteClientProps) {
  const router = useRouter()
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const emailMismatch =
    status === 'VALID' &&
    loggedInEmail &&
    invitedEmail &&
    loggedInEmail.toLowerCase() !== invitedEmail.toLowerCase()

  const handleAccept = async () => {
    setSubmitting(true)
    setError(null)
    try {
      const res = await fetch('/api/invites/accept', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      })
      const data = await res.json()
      if (!res.ok || !data.ok) {
        setError(data.error || 'No se pudo aceptar la invitación.')
        return
      }
      toast.success(`¡Bienvenido a ${data.businessName}!`)
      router.push('/dashboard')
      router.refresh()
    } catch {
      setError('Error de conexión. Intenta de nuevo.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#050507] text-zinc-100 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur-xl p-8 space-y-6">
        <div className="flex items-center justify-between">
          <span className="text-lg font-black tracking-wider text-white">BLITZR</span>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">
            INVITACIÓN
          </span>
        </div>

        {status !== 'VALID' ? (
          <div className="space-y-4">
            <div className="w-12 h-12 rounded-xl bg-red-500/15 border border-red-500/30 flex items-center justify-center text-red-400">
              <AlertCircle className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold text-white">
              {status === 'EXPIRED'
                ? 'Esta invitación expiró'
                : status === 'ALREADY_ACCEPTED'
                  ? 'Invitación ya utilizada'
                  : 'Invitación no válida'}
            </h1>
            <p className="text-sm text-zinc-400">
              {status === 'EXPIRED'
                ? 'Pide al dueño o administrador del negocio que genere un nuevo enlace.'
                : status === 'ALREADY_ACCEPTED'
                  ? 'Este enlace ya fue aceptado anteriormente. Puedes entrar directo a tu panel.'
                  : 'El enlace puede haber sido revocado o está incompleto.'}
            </p>
            <Link
              href="/dashboard"
              className="inline-flex w-full items-center justify-center px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-semibold text-white transition-colors"
            >
              Ir al panel
            </Link>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="w-12 h-12 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
              <Building2 className="w-6 h-6" />
            </div>

            <div className="space-y-1.5">
              <h1 className="text-xl font-bold text-white">
                Te invitaron a {businessName}
              </h1>
              <p className="text-sm text-zinc-400">
                {inviterName ? `${inviterName} te invitó` : 'Te invitaron'} a colaborar con el rol de{' '}
                <span className="text-cyan-300 font-semibold">{roleLabel}</span>.
              </p>
            </div>

            <div className="rounded-xl bg-black/40 border border-white/10 p-3.5 text-xs space-y-1">
              <p className="text-zinc-400">
                Invitación para: <span className="text-zinc-100 font-medium">{invitedEmail}</span>
              </p>
              {loggedInEmail && (
                <p className="text-zinc-400">
                  Sesión actual: <span className="text-zinc-100 font-medium">{loggedInEmail}</span>
                </p>
              )}
            </div>

            {emailMismatch && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200">
                Debes iniciar sesión con <strong>{invitedEmail}</strong> para aceptar esta invitación.
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 text-xs text-red-300">
                {error}
              </div>
            )}

            {!loggedInEmail ? (
              <Link
                href={`/login?next=${encodeURIComponent(`/invite/${token}`)}`}
                className="inline-flex w-full items-center justify-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-sm font-semibold shadow-lg shadow-cyan-500/20"
              >
                <LogIn className="w-4 h-4" />
                Iniciar sesión para aceptar
              </Link>
            ) : (
              <button
                type="button"
                disabled={submitting || Boolean(emailMismatch)}
                onClick={handleAccept}
                className="inline-flex w-full items-center justify-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-black text-sm font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Uniéndote...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    Unirme a {businessName}
                  </>
                )}
              </button>
            )}

            <p className="text-[11px] text-zinc-500 flex items-center gap-1.5 justify-center">
              <ShieldCheck className="w-3.5 h-3.5" />
              Enlace cifrado de un solo uso
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
