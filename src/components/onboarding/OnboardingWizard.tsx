'use client'

import React, { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { toast } from 'sonner'
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  Loader2,
  MapPin,
  MessageSquare,
  Plus,
  Sparkles,
  X,
} from 'lucide-react'
import { NICHES, type NicheTemplate } from '@/lib/business/niches'
import { MODULE_KEYS, MODULES, type ModuleKey } from '@/lib/business/modules'
import { createBusinessAction } from '@/app/actions/business'

interface OnboardingWizardProps {
  userName: string
  hasExistingBusiness: boolean
}

const KIND_LABELS: Record<NicheTemplate['kind'], { label: string; color: string }> = {
  PRODUCTS: { label: 'Productos', color: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30' },
  SERVICES: { label: 'Servicios', color: 'bg-purple-500/15 text-purple-300 border-purple-500/30' },
  MIXED: { label: 'Productos y servicios', color: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
}

export function OnboardingWizard({ userName, hasExistingBusiness }: OnboardingWizardProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [step, setStep] = useState<1 | 2 | 3>(1)

  // Paso 1: Giro
  const [selectedNicheKey, setSelectedNicheKey] = useState<string>('tienda')
  const selectedNiche = NICHES.find((n) => n.key === selectedNicheKey) ?? NICHES[0]

  // Paso 2: Datos
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [whatsappNumber, setWhatsappNumber] = useState('')
  const [areaDraft, setAreaDraft] = useState('')
  const [serviceAreas, setServiceAreas] = useState<string[]>([])

  // Paso 3: Módulos
  const [selectedModules, setSelectedModules] = useState<ModuleKey[]>(selectedNiche.modules)

  const handleSelectNiche = (niche: NicheTemplate) => {
    setSelectedNicheKey(niche.key)
    setSelectedModules(niche.modules)
  }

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

  const removeArea = (area: string) => {
    setServiceAreas((prev) => prev.filter((a) => a !== area))
  }

  const toggleModule = (key: ModuleKey) => {
    setSelectedModules((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    )
  }

  const goToStep2 = () => setStep(2)

  const goToStep3 = () => {
    if (name.trim().length < 2) {
      toast.error('Escribe el nombre de tu negocio (mínimo 2 caracteres).')
      return
    }
    const cleanPhone = whatsappNumber.replace(/\D/g, '')
    if (whatsappNumber.trim() && (cleanPhone.length < 10 || cleanPhone.length > 15)) {
      toast.error('El número de WhatsApp debe tener entre 10 y 15 dígitos (incluye código de país).')
      return
    }
    setStep(3)
  }

  const handleSubmit = () => {
    if (selectedModules.length === 0) {
      toast.error('Activa al menos un módulo para comenzar.')
      return
    }

    startTransition(async () => {
      const res = await createBusinessAction({
        name: name.trim(),
        nicheKey: selectedNicheKey,
        description: description.trim() || undefined,
        whatsappNumber: whatsappNumber.trim() || undefined,
        serviceAreas,
        modules: selectedModules,
      })

      if (!res.ok) {
        toast.error(res.error)
        return
      }

      toast.success(`¡${name.trim()} listo! Configuramos tus módulos.`)
      router.push('/dashboard')
      router.refresh()
    })
  }

  return (
    <div className="min-h-screen bg-[#050507] text-zinc-100 relative overflow-x-hidden">
      {/* Fondo ambiental sutil */}
      <div className="fixed inset-0 pointer-events-none">
        <div className="absolute -top-32 left-1/4 w-96 h-96 rounded-full bg-cyan-500/10 blur-[120px]" />
        <div className="absolute bottom-0 right-1/4 w-96 h-96 rounded-full bg-purple-600/10 blur-[120px]" />
      </div>

      <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-8">
        {/* Top bar */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="text-xl font-black tracking-wider text-white">BLITZR</span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
              MULTI-NEGOCIO
            </span>
          </div>
          {hasExistingBusiness && (
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-white px-3 py-1.5 rounded-full border border-white/10 bg-white/[0.03] transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Volver al panel
            </Link>
          )}
        </div>

        {/* Encabezado + indicador de pasos */}
        <div className="space-y-4">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-400">
            Hola, {userName}
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold text-white tracking-tight">
            {hasExistingBusiness ? 'Crea un nuevo negocio' : 'Configura tu negocio en 3 pasos'}
          </h1>
          <p className="text-sm text-zinc-400 max-w-2xl">
            BLITZR adapta los módulos, el catálogo y la vendedora IA al giro de tu empresa. Podrás cambiar todo en cualquier momento.
          </p>

          <div className="flex items-center gap-2 pt-2">
            {[
              { id: 1, label: '1. Giro' },
              { id: 2, label: '2. Datos' },
              { id: 3, label: '3. Módulos' },
            ].map((s, idx) => (
              <React.Fragment key={s.id}>
                <button
                  type="button"
                  onClick={() => {
                    if (s.id < step) setStep(s.id as 1 | 2 | 3)
                  }}
                  disabled={s.id > step}
                  className={`flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                    step === s.id
                      ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40'
                      : step > s.id
                        ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30 cursor-pointer'
                        : 'bg-white/[0.03] text-zinc-500 border-white/10 cursor-not-allowed'
                  }`}
                >
                  {step > s.id && <Check className="w-3.5 h-3.5" />}
                  {s.label}
                </button>
                {idx < 2 && <div className="h-[1px] w-6 bg-white/10" />}
              </React.Fragment>
            ))}
          </div>
        </div>

        {/* PASO 1: GIRO */}
        {step === 1 && (
          <section className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {NICHES.map((niche) => {
                const active = niche.key === selectedNicheKey
                const kindMeta = KIND_LABELS[niche.kind]
                return (
                  <button
                    key={niche.key}
                    type="button"
                    onClick={() => handleSelectNiche(niche)}
                    className={`text-left p-4 rounded-2xl border transition-all cursor-pointer ${
                      active
                        ? 'bg-cyan-500/10 border-cyan-400/50 shadow-[0_0_25px_rgba(34,211,238,0.12)]'
                        : 'bg-white/[0.03] border-white/10 hover:bg-white/[0.06] hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="text-sm font-semibold text-white">{niche.name}</h2>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border shrink-0 ${kindMeta.color}`}
                      >
                        {kindMeta.label}
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-zinc-400 leading-relaxed line-clamp-2">
                      {niche.defaultTone}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {niche.modules.map((m) => (
                        <span
                          key={m}
                          className="text-[10px] px-2 py-0.5 rounded-md bg-black/40 border border-white/10 text-zinc-300"
                        >
                          {MODULES[m].name}
                        </span>
                      ))}
                    </div>
                  </button>
                )
              })}
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={goToStep2}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-sm font-semibold shadow-lg shadow-cyan-500/20 transition-all cursor-pointer"
              >
                Continuar con {selectedNiche.name.split(' ')[0]}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </section>
        )}

        {/* PASO 2: DATOS DEL NEGOCIO */}
        {step === 2 && (
          <section className="rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur-xl p-6 sm:p-8 space-y-6">
            <div className="flex items-center gap-3 pb-4 border-b border-white/10">
              <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
                <Building2 className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-white">Datos de tu negocio</h2>
                <p className="text-xs text-zinc-400">
                  Plantilla seleccionada: <span className="text-cyan-300 font-medium">{selectedNiche.name}</span>
                </p>
              </div>
            </div>

            <div className="space-y-5">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2">
                  Nombre del negocio *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej. Clínica Dental Sonrisa, Refacciones del Norte..."
                  maxLength={80}
                  className="w-full rounded-xl bg-black/40 border border-white/15 px-4 py-3 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-cyan-400/60"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2">
                  ¿Qué vendes o qué problema resuelves? (Opcional)
                </label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={3}
                  maxLength={2000}
                  placeholder="Esta descripción ayuda a la Vendedora IA y al generador de marketing a hablar exactamente como tu negocio."
                  className="w-full rounded-xl bg-black/40 border border-white/15 px-4 py-3 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-cyan-400/60 resize-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2">
                    WhatsApp comercial (Opcional)
                  </label>
                  <div className="relative">
                    <MessageSquare className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      value={whatsappNumber}
                      onChange={(e) => setWhatsappNumber(e.target.value)}
                      placeholder="52 1 55 1234 5678"
                      className="w-full rounded-xl bg-black/40 border border-white/15 pl-10 pr-4 py-3 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-cyan-400/60"
                    />
                  </div>
                  <p className="mt-1.5 text-[11px] text-zinc-500">
                    Incluye código de país (sin + ni espacios obligatorios). Podrás vincular el QR después.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2">
                    Zonas que atiendes (Opcional)
                  </label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <MapPin className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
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
                        placeholder="CDMX, Puebla, Todo México..."
                        className="w-full rounded-xl bg-black/40 border border-white/15 pl-10 pr-3 py-3 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-cyan-400/60"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={addArea}
                      className="px-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-white transition-colors cursor-pointer"
                      aria-label="Agregar zona"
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
                            onClick={() => removeArea(area)}
                            className="hover:text-white cursor-pointer"
                            aria-label={`Quitar ${area}`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-white/10">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-white/15 text-sm text-zinc-300 hover:bg-white/5 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Cambiar giro
              </button>
              <button
                type="button"
                onClick={goToStep3}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-sm font-semibold shadow-lg shadow-cyan-500/20 transition-all cursor-pointer"
              >
                Elegir módulos
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </section>
        )}

        {/* PASO 3: MÓDULOS */}
        {step === 3 && (
          <section className="rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur-xl p-6 sm:p-8 space-y-6">
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/10">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-purple-500/15 border border-purple-500/30 flex items-center justify-center text-purple-300">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-white">Activa tus módulos</h2>
                  <p className="text-xs text-zinc-400">
                    Preseleccionamos los recomendados para <span className="text-white">{selectedNiche.name}</span>. Activa o apaga los que prefieras.
                  </p>
                </div>
              </div>
              <span className="text-xs font-semibold px-3 py-1 rounded-full bg-white/5 border border-white/10 text-zinc-300 shrink-0">
                {selectedModules.length} activos
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {MODULE_KEYS.map((key) => {
                const mod = MODULES[key]
                const enabled = selectedModules.includes(key)
                const recommended = selectedNiche.modules.includes(key)
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => toggleModule(key)}
                    className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                      enabled
                        ? 'bg-emerald-500/10 border-emerald-500/40'
                        : 'bg-black/30 border-white/10 hover:border-white/20 opacity-75 hover:opacity-100'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold text-white">{mod.name}</span>
                          {recommended && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/25">
                              Recomendado
                            </span>
                          )}
                          {mod.needsWhatsapp && (
                            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">
                              WhatsApp
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-zinc-400 leading-relaxed">{mod.description}</p>
                      </div>
                      <div
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 mt-0.5 ${
                          enabled
                            ? 'bg-emerald-500 border-emerald-400 text-black'
                            : 'border-white/25 bg-transparent'
                        }`}
                      >
                        {enabled && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-white/10">
              <button
                type="button"
                onClick={() => setStep(2)}
                disabled={isPending}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-white/15 text-sm text-zinc-300 hover:bg-white/5 transition-colors cursor-pointer disabled:opacity-50"
              >
                <ArrowLeft className="w-4 h-4" />
                Atrás
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={isPending}
                className="inline-flex items-center gap-2 px-7 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-black text-sm font-bold shadow-lg shadow-emerald-500/20 transition-all cursor-pointer disabled:opacity-60"
              >
                {isPending ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Creando negocio...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Crear {name.trim() || 'negocio'} y entrar
                  </>
                )}
              </button>
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
