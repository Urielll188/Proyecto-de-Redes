'use client'

import React, { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import {
  Building2,
  Check,
  Loader2,
  MapPin,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  X,
} from 'lucide-react'
import { MODULE_KEYS, MODULES, type ModuleKey } from '@/lib/business/modules'
import { getNiche } from '@/lib/business/niches'
import { updateBusinessSettingsAction } from '@/app/actions/business'

interface BusinessSettingsClientProps {
  business: {
    id: string
    name: string
    slug: string
    nicheKey: string
    description: string | null
    tone: string | null
    whatsappNumber: string | null
    serviceAreas: string[]
    currency: string
    timezone: string
    brandColor: string | null
    enabledModules: string[]
  }
  canManageModules: boolean
}

const CURRENCIES = ['MXN', 'USD', 'COP', 'ARS', 'CLP', 'PEN', 'EUR'] as const
const TIMEZONES = [
  'America/Mexico_City',
  'America/Monterrey',
  'America/Tijuana',
  'America/Bogota',
  'America/Lima',
  'America/Santiago',
  'America/Argentina/Buenos_Aires',
  'America/New_York',
  'America/Los_Angeles',
  'Europe/Madrid',
]

export function BusinessSettingsClient({
  business,
  canManageModules,
}: BusinessSettingsClientProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const niche = getNiche(business.nicheKey)

  const [name, setName] = useState(business.name)
  const [description, setDescription] = useState(business.description ?? '')
  const [tone, setTone] = useState(business.tone ?? niche.defaultTone)
  const [whatsappNumber, setWhatsappNumber] = useState(business.whatsappNumber ?? '')
  const [serviceAreas, setServiceAreas] = useState<string[]>(business.serviceAreas)
  const [areaDraft, setAreaDraft] = useState('')
  const [currency, setCurrency] = useState(business.currency || 'MXN')
  const [timezone, setTimezone] = useState(business.timezone || 'America/Mexico_City')
  const [enabledModules, setEnabledModules] = useState<string[]>(business.enabledModules)

  const addArea = () => {
    const clean = areaDraft.trim()
    if (!clean) return
    const parts = clean
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean)
    setServiceAreas((prev) => Array.from(new Set([...prev, ...parts])).slice(0, 50))
    setAreaDraft('')
  }

  const toggleModule = (key: ModuleKey) => {
    if (!canManageModules) return
    setEnabledModules((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    )
  }

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault()
    startTransition(async () => {
      const res = await updateBusinessSettingsAction({
        name,
        description,
        tone,
        whatsappNumber: whatsappNumber.trim() || null,
        serviceAreas,
        currency: currency as (typeof CURRENCIES)[number],
        timezone,
        ...(canManageModules ? { enabledModules } : {}),
      })
      if (!res.ok) {
        toast.error(res.error)
        return
      }
      toast.success('Configuración del negocio guardada.')
      router.refresh()
    })
  }

  return (
    <form onSubmit={handleSave} className="space-y-8 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-400">
            Negocio activo
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-white mt-1">
            Perfil y módulos de {business.name}
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Giro: <span className="text-zinc-200 font-medium">{niche.name}</span> · Identificador:{' '}
            <code className="text-xs text-zinc-400">{business.slug}</code>
          </p>
        </div>
        <button
          type="submit"
          disabled={isPending}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-sm font-semibold shadow-lg shadow-cyan-500/20 transition-all cursor-pointer disabled:opacity-60"
        >
          {isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Guardar cambios
        </button>
      </div>

      {/* Datos generales */}
      <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 space-y-5">
        <div className="flex items-center gap-2.5">
          <Building2 className="w-5 h-5 text-cyan-400" />
          <h2 className="text-base font-semibold text-white">Identidad y voz de la IA</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
              Nombre comercial
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl bg-black/40 border border-white/15 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400/60"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
              WhatsApp comercial
            </label>
            <input
              type="tel"
              value={whatsappNumber}
              onChange={(e) => setWhatsappNumber(e.target.value)}
              placeholder="5215512345678"
              className="w-full rounded-xl bg-black/40 border border-white/15 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-cyan-400/60"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
            Descripción del negocio
          </label>
          <textarea
            rows={3}
            maxLength={2000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe qué ofrece tu negocio, horarios, garantías o diferenciales."
            className="w-full rounded-xl bg-black/40 border border-white/15 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-cyan-400/60 resize-none"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Tono de voz para la Vendedora IA y Marketing
            </label>
            <button
              type="button"
              onClick={() => setTone(niche.defaultTone)}
              className="inline-flex items-center gap-1 text-[11px] text-cyan-400 hover:text-cyan-300 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Restaurar sugerido
            </button>
          </div>
          <textarea
            rows={2}
            maxLength={1000}
            value={tone}
            onChange={(e) => setTone(e.target.value)}
            className="w-full rounded-xl bg-black/40 border border-white/15 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400/60 resize-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
              Moneda del catálogo
            </label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full rounded-xl bg-black/60 border border-white/15 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400/60"
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c} className="bg-zinc-900">
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
              Zona horaria
            </label>
            <select
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="w-full rounded-xl bg-black/60 border border-white/15 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400/60"
            >
              {TIMEZONES.map((tz) => (
                <option key={tz} value={tz} className="bg-zinc-900">
                  {tz}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
            Zonas que atiende
          </label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <MapPin className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={areaDraft}
                onChange={(e) => setAreaDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    addArea()
                  }
                }}
                placeholder="Agrega ciudades o colonias (Enter para añadir)"
                className="w-full rounded-xl bg-black/40 border border-white/15 pl-9 pr-3 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-cyan-400/60"
              />
            </div>
            <button
              type="button"
              onClick={addArea}
              className="px-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-white cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
          {serviceAreas.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {serviceAreas.map((area) => (
                <span
                  key={area}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs bg-cyan-500/10 text-cyan-300 border border-cyan-500/25"
                >
                  {area}
                  <button
                    type="button"
                    onClick={() => setServiceAreas((prev) => prev.filter((a) => a !== area))}
                    className="hover:text-white cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Módulos activos */}
      <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-5 h-5 text-purple-400" />
            <div>
              <h2 className="text-base font-semibold text-white">Módulos activos</h2>
              <p className="text-xs text-zinc-400">
                El menú y las automatizaciones del negocio se ajustan a los módulos encendidos.
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-zinc-300">
            {enabledModules.length} / {MODULE_KEYS.length}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {MODULE_KEYS.map((key) => {
            const mod = MODULES[key]
            const active = enabledModules.includes(key)
            return (
              <button
                key={key}
                type="button"
                disabled={!canManageModules}
                onClick={() => toggleModule(key)}
                className={`text-left p-4 rounded-xl border transition-all ${
                  active
                    ? 'bg-emerald-500/10 border-emerald-500/40'
                    : 'bg-black/30 border-white/10 opacity-70 hover:opacity-100'
                } ${canManageModules ? 'cursor-pointer' : 'cursor-not-allowed'}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-white">{mod.name}</span>
                      {mod.needsWhatsapp && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">
                          WhatsApp
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-zinc-400">{mod.description}</p>
                  </div>
                  <div
                    className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 mt-0.5 ${
                      active
                        ? 'bg-emerald-500 border-emerald-400 text-black'
                        : 'border-white/25'
                    }`}
                  >
                    {active && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                  </div>
                </div>
              </button>
            )
          })}
        </div>
      </section>
    </form>
  )
}
