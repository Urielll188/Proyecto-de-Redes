'use client'

import { useState, type FormEvent } from 'react'
import { createClient } from '@/utils/supabase/client'

/** Entrada con correo y contraseña. Solo inicia sesión; no crea cuentas. */
export function PasswordLogin() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setLoading(true)
    setError(null)

    const { error: authError } = await createClient().auth.signInWithPassword({ email: email.trim(), password })
    if (authError) {
      setError(
        authError.code === 'invalid_credentials'
          ? 'Correo o contraseña incorrectos.'
          : 'No se pudo iniciar sesión. Intenta de nuevo.',
      )
      setLoading(false)
      return
    }

    const next = new URLSearchParams(window.location.search).get('next') ?? ''
    // Solo rutas internas: el navegador trata "//" y "/\" como otro dominio.
    window.location.assign(/^\/(?![/\\])/.test(next) ? next : '/dashboard')
  }

  const inputClass =
    'min-h-11 w-full rounded-[16px] border border-[#2a2522] bg-[#1d1916] px-4 py-2.5 text-sm text-[#f6efe8] placeholder:text-[#b3a89d]/70 transition-colors focus:border-[#eba463] focus:outline-none'

  return (
    <form onSubmit={handleSubmit} className="flex w-full flex-col gap-2.5">
      <input
        type="email"
        required
        autoComplete="email"
        aria-label="Correo"
        placeholder="Correo electrónico"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        className={inputClass}
      />
      <input
        type="password"
        required
        autoComplete="current-password"
        aria-label="Contraseña"
        placeholder="Contraseña"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        className={inputClass}
      />
      {error && (
        <p role="alert" className="text-center text-xs text-red-300">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={loading}
        className="bz-press mt-1 inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-full border border-[#eba463]/40 bg-[#eba463]/15 px-5 text-sm font-bold text-[#eba463] transition-colors hover:bg-[#eba463]/25 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {loading ? 'Entrando...' : 'Entrar con correo'}
      </button>
    </form>
  )
}
