'use client'

import React, { type CSSProperties, useState } from 'react'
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
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-x-clip bg-[#080707] px-4 py-10 text-[#f6efe8]">
      {/* Manchas ambientales v3 */}
      <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -left-24 -top-24 size-[340px] rounded-full bg-[#eba463]/20 blur-[110px] [animation:bz-drift1_14s_ease-in-out_infinite_alternate]" />
        <div className="absolute -bottom-24 -right-24 size-[340px] rounded-full bg-[#7c5cff]/18 blur-[110px] [animation:bz-drift2_16s_ease-in-out_infinite_alternate]" />
      </div>

      <section className="bz-enter relative z-10 w-full max-w-[440px] space-y-6 rounded-[28px] border border-white/10 bg-[#14110f]/95 p-6 shadow-[0_32px_90px_-30px_rgba(0,0,0,0.9)] sm:p-8">
        <div className="flex items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-2.5 font-display text-xl font-extrabold tracking-[-0.04em] text-[#f6efe8]"
          >
            <span className="grid size-8 place-items-center rounded-[10px] border border-[#eba463]/35 bg-[#1d1916]">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
                <polygon points="12,2.5 22,20.5 2,20.5" fill="#eba463" />
                <text
                  x="12"
                  y="18.2"
                  textAnchor="middle"
                  fill="#080707"
                  fontSize="10"
                  fontWeight="900"
                  fontFamily="system-ui, sans-serif"
                >
                  B
                </text>
              </svg>
            </span>
            BLITZR
          </Link>
          <span
            className="bz-tint rounded-full px-3 py-1 text-xs font-bold"
            style={{ '--c': '#eba463' } as CSSProperties}
          >
            Invitación
          </span>
        </div>

        {status !== 'VALID' ? (
          <div className="space-y-4">
            <div className="grid size-13 place-items-center rounded-[18px] border border-red-500/35 bg-red-950/60 text-red-300">
              <AlertCircle className="size-6" aria-hidden />
            </div>
            <h1 className="font-display text-[clamp(24px,7vw,30px)] font-extrabold leading-tight tracking-[-0.03em] text-[#f6efe8]">
              {status === 'EXPIRED'
                ? 'Esta invitación expiró'
                : status === 'ALREADY_ACCEPTED'
                  ? 'Invitación ya utilizada'
                  : 'Invitación no válida'}
            </h1>
            <p className="text-sm leading-relaxed text-[#b3a89d]">
              {status === 'EXPIRED'
                ? 'Pide al dueño o administrador del negocio que genere un nuevo enlace.'
                : status === 'ALREADY_ACCEPTED'
                  ? 'Este enlace ya fue aceptado anteriormente. Puedes entrar directo a tu panel.'
                  : 'El enlace puede haber sido revocado o está incompleto.'}
            </p>
            <Link
              href="/dashboard"
              className="bz-press inline-flex min-h-[52px] w-full items-center justify-center rounded-full bg-[#f6efe8] px-6 text-base font-extrabold text-[#080707] transition-colors hover:bg-white"
            >
              Ir al panel
            </Link>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="grid size-13 place-items-center rounded-[18px] border border-[#eba463]/35 bg-[#eba463]/14 text-[#eba463]">
              <Building2 className="size-6" aria-hidden />
            </div>

            <div className="space-y-2">
              <h1 className="line-clamp-2 break-words font-display text-[clamp(24px,7vw,32px)] font-extrabold leading-[1.08] tracking-[-0.03em] text-[#f6efe8]">
                Te invitaron a {businessName}
              </h1>
              <p className="text-sm leading-relaxed text-[#b3a89d]">
                {inviterName ? `${inviterName} te invitó` : 'Te invitaron'} a colaborar con el rol de{' '}
                <span className="font-bold text-[#eba463]">{roleLabel}</span>.
              </p>
            </div>

            <div className="space-y-1.5 rounded-[20px] border border-[#2a2522] bg-[#1d1916] p-4 text-xs">
              <p className="break-all text-[#b3a89d]">
                Invitación para:{' '}
                <span className="font-bold text-[#f6efe8]">{invitedEmail}</span>
              </p>
              {loggedInEmail && (
                <p className="break-all text-[#b3a89d]">
                  Sesión actual:{' '}
                  <span className="font-bold text-[#f6efe8]">{loggedInEmail}</span>
                </p>
              )}
            </div>

            {emailMismatch && (
              <div
                role="alert"
                className="rounded-[18px] border border-amber-500/35 bg-amber-950/50 p-3.5 text-xs leading-relaxed text-amber-200"
              >
                Debes iniciar sesión con <strong>{invitedEmail}</strong> para aceptar esta invitación.
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-[18px] border border-red-500/35 bg-red-950/60 p-3.5 text-xs leading-relaxed text-red-200"
              >
                {error}
              </div>
            )}

            {!loggedInEmail ? (
              <Link
                href={`/login?next=${encodeURIComponent(`/invite/${token}`)}`}
                className="bz-press inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#f6efe8] px-6 text-base font-extrabold text-[#080707] transition-colors hover:bg-white"
              >
                <LogIn className="size-5 shrink-0" aria-hidden />
                <span>Iniciar sesión para aceptar</span>
              </Link>
            ) : (
              <button
                type="button"
                disabled={submitting || Boolean(emailMismatch)}
                onClick={handleAccept}
                className="bz-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#eba463] px-6 text-base font-extrabold text-[#080707] shadow-[0_14px_38px_-14px_rgba(235,164,99,0.65)] transition-colors hover:bg-[#f5b77a] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 className="size-5 animate-spin" aria-hidden />
                    <span>Uniéndote...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="size-5 shrink-0" aria-hidden />
                    <span className="line-clamp-1">Unirme a {businessName}</span>
                  </>
                )}
              </button>
            )}

            <p className="flex items-center justify-center gap-1.5 text-xs text-[#b3a89d]">
              <ShieldCheck className="size-4 shrink-0 text-[#5eead4]" aria-hidden />
              <span>Enlace cifrado de un solo uso</span>
            </p>
          </div>
        )}
      </section>
    </div>
  )
}
