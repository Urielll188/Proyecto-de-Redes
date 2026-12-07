'use client'

import React, { useState, useTransition, type CSSProperties } from 'react'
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
import type {
  BusinessFicha,
  BusinessStrategy,
} from '@/lib/profile/business-profile-schema'
import { BusinessInterviewModal } from './BusinessInterviewModal'
import { SalesStrategyCard } from './SalesStrategyCard'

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
  initialFicha?: BusinessFicha | null
  initialStrategy?: BusinessStrategy | null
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

const INPUT_CLASS =
  'min-h-12 w-full rounded-[18px] border border-line bg-raised px-4 py-2.5 text-base text-foreground placeholder:text-muted focus:border-accent focus:outline-none sm:text-sm'

export function BusinessSettingsClient({
  business,
  initialFicha = null,
  initialStrategy = null,
  canManageModules,
}: BusinessSettingsClientProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const niche = getNiche(business.nicheKey)
  const [interviewOpen, setInterviewOpen] = useState(false)
  const [ficha, setFicha] = useState<BusinessFicha | null>(initialFicha)
  const [strategy, setStrategy] = useState<BusinessStrategy | null>(initialStrategy)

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
    <form onSubmit={handleSave} className="mx-auto max-w-5xl space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm text-muted">Configuración</p>
          <h1 className="line-clamp-2 font-display text-[clamp(26px,8vw,38px)] font-extrabold leading-tight tracking-[-0.035em] text-foreground">
            {business.name}
          </h1>
          <p className="mt-1 text-sm text-muted">
            Giro: <span className="font-semibold text-foreground">{niche.name}</span> · Enlace:{' '}
            <code className="text-xs text-muted">/t/{business.slug}</code>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setInterviewOpen(true)}
            className="bz-tint bz-press inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full px-4 text-sm font-bold"
            style={{ '--c': '#b9a4ff' } as CSSProperties}
          >
            <Sparkles className="size-4" aria-hidden />
            Completar con IA
          </button>
          <button
            type="submit"
            disabled={isPending}
            className="bz-press inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-full bg-foreground px-6 text-sm font-extrabold text-background disabled:opacity-40"
          >
            {isPending ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <Save className="size-4" aria-hidden />
            )}
            Guardar cambios
          </button>
        </div>
      </header>

      {/* Identidad y voz de la IA */}
      <section className="space-y-5 rounded-[28px] border border-line bg-surface/90 p-[18px] sm:p-6">
        <div className="flex items-center gap-3">
          <span
            className="bz-tint grid size-11 shrink-0 place-items-center rounded-[16px]"
            style={{ '--c': '#eba463' } as CSSProperties}
          >
            <Building2 className="size-5" aria-hidden />
          </span>
          <h2 className="font-display text-xl font-extrabold text-foreground">
            Identidad y voz de la IA
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="block text-sm font-bold text-foreground">Nombre comercial</span>
            <input
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={INPUT_CLASS}
            />
          </label>

          <label className="block space-y-1.5">
            <span className="block text-sm font-bold text-foreground">WhatsApp comercial</span>
            <input
              type="tel"
              value={whatsappNumber}
              onChange={(e) => setWhatsappNumber(e.target.value)}
              placeholder="5215512345678"
              className={INPUT_CLASS}
            />
          </label>
        </div>

        <label className="block space-y-1.5">
          <span className="block text-sm font-bold text-foreground">Descripción del negocio</span>
          <textarea
            rows={3}
            maxLength={2000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe qué ofrece tu negocio, horarios, garantías o diferenciales."
            className={`${INPUT_CLASS} min-h-24 resize-none`}
          />
        </label>

        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-sm font-bold text-foreground">
              Tono de voz para la vendedora IA y marketing
            </label>
            <button
              type="button"
              onClick={() => setTone(niche.defaultTone)}
              className="bz-press inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border border-line bg-raised px-3 text-xs font-bold text-accent"
            >
              <RotateCcw className="size-3.5" aria-hidden />
              Restaurar sugerido
            </button>
          </div>
          <textarea
            rows={2}
            maxLength={1000}
            value={tone}
            onChange={(e) => setTone(e.target.value)}
            className={`${INPUT_CLASS} min-h-20 resize-none`}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="block text-sm font-bold text-foreground">Moneda del catálogo</span>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className={INPUT_CLASS}
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="block text-sm font-bold text-foreground">Zona horaria</span>
            <select
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className={INPUT_CLASS}
            >
              {TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="space-y-2">
          <span className="block text-sm font-bold text-foreground">Zonas que atiende</span>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <MapPin
                className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted"
                aria-hidden
              />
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
                className="min-h-12 w-full rounded-full border border-line bg-raised pl-11 pr-4 text-sm text-foreground placeholder:text-muted focus:border-accent focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={addArea}
              aria-label="Añadir zona"
              className="bz-press inline-flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line bg-raised text-foreground"
            >
              <Plus className="size-5" aria-hidden />
            </button>
          </div>
          {serviceAreas.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {serviceAreas.map((area) => (
                <span
                  key={area}
                  className="bz-tint inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold"
                  style={{ '--c': '#5eead4' } as CSSProperties}
                >
                  {area}
                  <button
                    type="button"
                    onClick={() => setServiceAreas((prev) => prev.filter((a) => a !== area))}
                    aria-label={`Quitar ${area}`}
                    className="cursor-pointer opacity-75 hover:opacity-100"
                  >
                    <X className="size-3.5" aria-hidden />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Ficha operativa */}
      {ficha && (
        <section className="space-y-4 rounded-[28px] border border-line bg-surface/90 p-[18px] sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-extrabold text-foreground">
                Ficha operativa de la vendedora IA
              </h2>
              <p className="text-xs text-muted">
                La vendedora usa estos datos reales al responder entregas, pagos, horarios y políticas.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setInterviewOpen(true)}
              className="bz-press inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-line bg-raised px-4 text-xs font-bold text-foreground"
            >
              <Sparkles className="size-4 text-accent" aria-hidden />
              Actualizar con IA
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {ficha.delivery && (
              <div className="rounded-[20px] border border-line bg-raised p-4">
                <p className="text-xs font-bold text-muted">Entregas y envíos</p>
                <p className="mt-1 text-sm text-foreground">{ficha.delivery}</p>
              </div>
            )}
            {ficha.paymentMethods && (
              <div className="rounded-[20px] border border-line bg-raised p-4">
                <p className="text-xs font-bold text-muted">Formas de pago</p>
                <p className="mt-1 text-sm text-foreground">{ficha.paymentMethods}</p>
              </div>
            )}
            {ficha.schedule && (
              <div className="rounded-[20px] border border-line bg-raised p-4">
                <p className="text-xs font-bold text-muted">Horario</p>
                <p className="mt-1 text-sm text-foreground">{ficha.schedule}</p>
              </div>
            )}
            {ficha.policies && (
              <div className="rounded-[20px] border border-line bg-raised p-4">
                <p className="text-xs font-bold text-muted">Políticas</p>
                <p className="mt-1 text-sm text-foreground">{ficha.policies}</p>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Estrategia de ventas */}
      {strategy && <SalesStrategyCard businessName={name} strategy={strategy} />}

      {/* Módulos activos */}
      <section className="space-y-4 rounded-[28px] border border-line bg-surface/90 p-[18px] sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <span
              className="bz-tint grid size-11 shrink-0 place-items-center rounded-[16px]"
              style={{ '--c': '#b9a4ff' } as CSSProperties}
            >
              <Sparkles className="size-5" aria-hidden />
            </span>
            <div>
              <h2 className="font-display text-xl font-extrabold text-foreground">Módulos activos</h2>
              <p className="text-xs text-muted">
                El menú y las automatizaciones del negocio se ajustan a los módulos encendidos.
              </p>
            </div>
          </div>
          <span
            className="bz-tint rounded-full px-3.5 py-1 text-xs font-bold"
            style={{ '--c': '#5eead4' } as CSSProperties}
          >
            {enabledModules.length} / {MODULE_KEYS.length}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {MODULE_KEYS.map((key) => {
            const mod = MODULES[key]
            const active = enabledModules.includes(key)
            return (
              <button
                key={key}
                type="button"
                disabled={!canManageModules}
                onClick={() => toggleModule(key)}
                className={`bz-press rounded-[22px] border p-4 text-left transition-all ${
                  active
                    ? 'border-accent/60 bg-raised'
                    : 'border-line bg-surface/50 opacity-70 hover:opacity-100'
                } ${canManageModules ? 'cursor-pointer' : 'cursor-not-allowed'}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-sm font-extrabold text-foreground">
                        {mod.name}
                      </span>
                      {mod.needsWhatsapp && (
                        <span
                          className="bz-tint rounded-full px-2.5 py-0.5 text-xs font-bold"
                          style={{ '--c': '#5eead4' } as CSSProperties}
                        >
                          WhatsApp
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-muted">{mod.description}</p>
                  </div>
                  <div
                    className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border ${
                      active
                        ? 'border-transparent bg-foreground text-background'
                        : 'border-line bg-surface'
                    }`}
                  >
                    {active && <Check className="size-3.5 stroke-[3]" aria-hidden />}
                  </div>
                </div>
              </button>
            )
          })}
        </div>
      </section>

      {interviewOpen && (
        <BusinessInterviewModal
          businessName={name}
          initialFicha={ficha}
          onClose={() => setInterviewOpen(false)}
          onCompleted={(result) => {
            if (result.description !== null) setDescription(result.description)
            if (result.tone !== null) setTone(result.tone)
            if (result.serviceAreas.length > 0) setServiceAreas(result.serviceAreas)
            setFicha(result.ficha)
            if (result.estrategia) setStrategy(result.estrategia)
            toast.success('Ficha del negocio y Estrategia de ventas guardadas.')
            router.refresh()
          }}
        />
      )}
    </form>
  )
}
