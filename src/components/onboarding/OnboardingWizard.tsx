'use client'

import React, { type CSSProperties, useState, useTransition } from 'react'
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
  PRODUCTS: { label: 'Productos', color: '#eba463' },
  SERVICES: { label: 'Servicios', color: '#b9a4ff' },
  MIXED: { label: 'Productos y servicios', color: '#5eead4' },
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

  const fieldClass =
    'min-h-12 w-full rounded-[18px] border border-[#2a2522] bg-[#1d1916] px-4 py-3 text-sm text-[#f6efe8] placeholder:text-[#b3a89d]/65 transition-colors focus:border-[#eba463] focus:outline-none'

  return (
    <div className="relative min-h-dvh overflow-x-clip bg-[#080707] text-[#f6efe8]">
      {/* Manchas ambientales v3 */}
      <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -left-28 -top-24 size-[380px] rounded-full bg-[#eba463]/18 blur-[120px] [animation:bz-drift1_14s_ease-in-out_infinite_alternate]" />
        <div className="absolute -bottom-24 -right-24 size-[360px] rounded-full bg-[#7c5cff]/16 blur-[120px] [animation:bz-drift2_16s_ease-in-out_infinite_alternate]" />
      </div>

      <div className="relative z-10 mx-auto max-w-4xl space-y-7 px-4 py-7 sm:px-6 sm:py-12">
        {/* Barra superior */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-[12px] border border-[#eba463]/35 bg-[#14110f]">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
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
            <span className="font-display text-xl font-extrabold tracking-[-0.04em] text-[#f6efe8]">
              BLITZR
            </span>
            <span
              className="bz-tint rounded-full px-2.5 py-0.5 text-xs font-bold"
              style={{ '--c': '#eba463' } as CSSProperties}
            >
              Nuevo negocio
            </span>
          </div>

          {hasExistingBusiness && (
            <Link
              href="/dashboard"
              className="bz-press inline-flex min-h-11 items-center gap-2 rounded-full border border-white/12 bg-[#14110f] px-4 text-xs font-bold text-[#b3a89d] transition-colors hover:border-white/25 hover:text-[#f6efe8]"
            >
              <ArrowLeft className="size-4" aria-hidden />
              Volver al panel
            </Link>
          )}
        </header>

        {/* Encabezado + indicador de pasos */}
        <div className="space-y-3">
          <p className="text-sm font-bold text-[#eba463]">Hola, {userName}</p>
          <h1 className="line-clamp-2 break-words font-display text-[clamp(28px,8vw,42px)] font-extrabold leading-[1.04] tracking-[-0.035em] text-[#f6efe8]">
            {hasExistingBusiness ? 'Crea un nuevo negocio' : 'Configura tu negocio en 3 pasos'}
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-[#b3a89d] sm:text-base">
            BLITZR adapta tu catálogo, tus herramientas y tu vendedora IA a lo que vendes. Podrás cambiar todo cuando quieras.
          </p>

          <nav aria-label="Pasos de configuración" className="flex flex-wrap items-center gap-2 pt-2">
            {[
              { id: 1, label: '1. Giro' },
              { id: 2, label: '2. Datos' },
              { id: 3, label: '3. Módulos' },
            ].map((s) => {
              const isActive = step === s.id
              const isDone = step > s.id
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    if (isDone) setStep(s.id as 1 | 2 | 3)
                  }}
                  disabled={s.id > step}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-xs font-bold transition-all ${
                    isActive
                      ? 'border-[#eba463]/60 bg-[#eba463]/16 text-[#eba463]'
                      : isDone
                        ? 'cursor-pointer border-[#5eead4]/40 bg-[#0c2e2a] text-[#7ff0dc]'
                        : 'cursor-not-allowed border-white/10 bg-[#14110f] text-[#b3a89d]/60'
                  }`}
                >
                  {isDone && <Check className="size-4" aria-hidden />}
                  {s.label}
                </button>
              )
            })}
          </nav>
        </div>

        {/* PASO 1: GIRO */}
        {step === 1 && (
          <section className="space-y-6">
            <div className="bz-stagger grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {NICHES.map((niche) => {
                const active = niche.key === selectedNicheKey
                const kindMeta = KIND_LABELS[niche.kind]
                return (
                  <button
                    key={niche.key}
                    type="button"
                    onClick={() => handleSelectNiche(niche)}
                    className={`bz-press flex cursor-pointer flex-col rounded-[28px] border p-5 text-left transition-all ${
                      active
                        ? 'border-[#eba463] bg-[#1a1410] shadow-[0_18px_50px_-24px_rgba(235,164,99,0.55)]'
                        : 'border-white/10 bg-[#14110f]/95 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <h2 className="line-clamp-2 break-words font-display text-lg font-extrabold leading-snug text-[#f6efe8]">
                        {niche.name}
                      </h2>
                      <span
                        className="bz-tint shrink-0 rounded-full px-2.5 py-1 text-xs font-bold"
                        style={{ '--c': kindMeta.color } as CSSProperties}
                      >
                        {kindMeta.label}
                      </span>
                    </div>
                    <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#b3a89d]">
                      {niche.defaultTone}
                    </p>
                    <div className="mt-3.5 flex flex-wrap gap-1.5">
                      {niche.modules.map((m) => (
                        <span
                          key={m}
                          className="rounded-full border border-[#2a2522] bg-[#1d1916] px-2.5 py-0.5 text-xs font-medium text-[#b3a89d]"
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
                className="bz-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#f6efe8] px-7 text-base font-extrabold text-[#080707] transition-colors hover:bg-white sm:w-auto"
              >
                <span>Continuar con {selectedNiche.name.split(' ')[0]}</span>
                <ArrowRight className="size-5 shrink-0" aria-hidden />
              </button>
            </div>
          </section>
        )}

        {/* PASO 2: DATOS DEL NEGOCIO */}
        {step === 2 && (
          <section className="bz-enter space-y-6 rounded-[28px] border border-white/10 bg-[#14110f]/95 p-5 sm:p-8">
            <div className="flex items-center gap-3.5 border-b border-white/10 pb-4">
              <div className="grid size-12 shrink-0 place-items-center rounded-[16px] border border-[#eba463]/35 bg-[#eba463]/14 text-[#eba463]">
                <Building2 className="size-6" aria-hidden />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-xl font-extrabold text-[#f6efe8]">
                  Datos de tu negocio
                </h2>
                <p className="text-xs text-[#b3a89d]">
                  Plantilla elegida:{' '}
                  <span className="font-bold text-[#eba463]">{selectedNiche.name}</span>
                </p>
              </div>
            </div>

            <div className="space-y-5">
              <div>
                <label
                  htmlFor="ob-name"
                  className="mb-2 block text-xs font-bold uppercase tracking-[0.08em] text-[#b3a89d]"
                >
                  Nombre del negocio *
                </label>
                <input
                  id="ob-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej. Remate de Libros, Clínica Dental Sonrisa..."
                  maxLength={80}
                  className={fieldClass}
                />
              </div>

              <div>
                <label
                  htmlFor="ob-desc"
                  className="mb-2 block text-xs font-bold uppercase tracking-[0.08em] text-[#b3a89d]"
                >
                  ¿Qué vendes o qué problema resuelves? (Opcional)
                </label>
                <textarea
                  id="ob-desc"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={3}
                  maxLength={2000}
                  placeholder="Esta descripción ayuda a tu vendedora IA a responder con tus palabras."
                  className={`${fieldClass} resize-none`}
                />
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="ob-wa"
                    className="mb-2 block text-xs font-bold uppercase tracking-[0.08em] text-[#b3a89d]"
                  >
                    WhatsApp comercial (Opcional)
                  </label>
                  <div className="relative">
                    <MessageSquare
                      className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#b3a89d]"
                      aria-hidden
                    />
                    <input
                      id="ob-wa"
                      type="tel"
                      value={whatsappNumber}
                      onChange={(e) => setWhatsappNumber(e.target.value)}
                      placeholder="52 1 55 1234 5678"
                      className={`${fieldClass} pl-10`}
                    />
                  </div>
                  <p className="mt-1.5 text-xs text-[#b3a89d]">
                    Incluye código de país. Podrás vincular el QR después.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="ob-areas"
                    className="mb-2 block text-xs font-bold uppercase tracking-[0.08em] text-[#b3a89d]"
                  >
                    Zonas que atiendes (Opcional)
                  </label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <MapPin
                        className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#b3a89d]"
                        aria-hidden
                      />
                      <input
                        id="ob-areas"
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
                        className={`${fieldClass} pl-10 pr-3`}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={addArea}
                      className="bz-press inline-flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-[18px] border border-[#2a2522] bg-[#1d1916] text-[#f6efe8] transition-colors hover:border-[#eba463]"
                      aria-label="Agregar zona"
                    >
                      <Plus className="size-5" aria-hidden />
                    </button>
                  </div>

                  {serviceAreas.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {serviceAreas.map((area) => (
                        <span
                          key={area}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#eba463]/35 bg-[#eba463]/14 px-3 py-1 text-xs font-bold text-[#eba463]"
                        >
                          {area}
                          <button
                            type="button"
                            onClick={() => removeArea(area)}
                            className="inline-flex size-5 cursor-pointer items-center justify-center rounded-full hover:bg-black/20"
                            aria-label={`Quitar ${area}`}
                          >
                            <X className="size-3.5" aria-hidden />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-col-reverse gap-3 border-t border-white/10 pt-5 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="bz-press inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-full border border-white/15 px-5 text-sm font-bold text-[#f6efe8] transition-colors hover:border-white/30"
              >
                <ArrowLeft className="size-4" aria-hidden />
                Cambiar giro
              </button>
              <button
                type="button"
                onClick={goToStep3}
                className="bz-press inline-flex min-h-[52px] cursor-pointer items-center justify-center gap-2 rounded-full bg-[#f6efe8] px-7 text-base font-extrabold text-[#080707] transition-colors hover:bg-white"
              >
                Elegir módulos
                <ArrowRight className="size-5" aria-hidden />
              </button>
            </div>
          </section>
        )}

        {/* PASO 3: MÓDULOS */}
        {step === 3 && (
          <section className="bz-enter space-y-6 rounded-[28px] border border-white/10 bg-[#14110f]/95 p-5 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
              <div className="flex items-center gap-3.5">
                <div className="grid size-12 shrink-0 place-items-center rounded-[16px] border border-[#b9a4ff]/35 bg-[#1f1838] text-[#cbbcff]">
                  <Sparkles className="size-6" aria-hidden />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-xl font-extrabold text-[#f6efe8]">
                    Activa tus módulos
                  </h2>
                  <p className="text-xs text-[#b3a89d]">
                    Preseleccionamos los recomendados para{' '}
                    <span className="font-bold text-[#f6efe8]">{selectedNiche.name}</span>.
                  </p>
                </div>
              </div>
              <span className="rounded-full border border-white/12 bg-[#1d1916] px-3.5 py-1.5 text-xs font-bold text-[#f6efe8]">
                {selectedModules.length} activos
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {MODULE_KEYS.map((key) => {
                const mod = MODULES[key]
                const enabled = selectedModules.includes(key)
                const recommended = selectedNiche.modules.includes(key)
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => toggleModule(key)}
                    className={`bz-press flex cursor-pointer items-start justify-between gap-3 rounded-[22px] border p-4 text-left transition-all ${
                      enabled
                        ? 'border-[#5eead4]/55 bg-[#0c2e2a]/55'
                        : 'border-[#2a2522] bg-[#1d1916]/75 opacity-80 hover:border-white/25 hover:opacity-100'
                    }`}
                  >
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-display text-base font-extrabold text-[#f6efe8]">
                          {mod.name}
                        </span>
                        {recommended && (
                          <span
                            className="bz-tint rounded-full px-2 py-0.5 text-xs font-bold"
                            style={{ '--c': '#eba463' } as CSSProperties}
                          >
                            Recomendado
                          </span>
                        )}
                        {mod.needsWhatsapp && (
                          <span
                            className="bz-tint rounded-full px-2 py-0.5 text-xs font-bold"
                            style={{ '--c': '#5eead4' } as CSSProperties}
                          >
                            WhatsApp
                          </span>
                        )}
                      </div>
                      <p className="text-xs leading-relaxed text-[#b3a89d]">{mod.description}</p>
                    </div>
                    <span
                      aria-hidden
                      className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border transition-colors ${
                        enabled
                          ? 'border-[#5eead4] bg-[#5eead4] text-[#080707]'
                          : 'border-white/25 bg-transparent'
                      }`}
                    >
                      {enabled && <Check className="size-3.5 stroke-[3]" />}
                    </span>
                  </button>
                )
              })}
            </div>

            <div className="flex flex-col-reverse gap-3 border-t border-white/10 pt-5 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                onClick={() => setStep(2)}
                disabled={isPending}
                className="bz-press inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-full border border-white/15 px-5 text-sm font-bold text-[#f6efe8] transition-colors hover:border-white/30 disabled:opacity-50"
              >
                <ArrowLeft className="size-4" aria-hidden />
                Atrás
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={isPending}
                className="bz-press inline-flex min-h-[52px] cursor-pointer items-center justify-center gap-2 rounded-full bg-[#eba463] px-7 text-base font-extrabold text-[#080707] shadow-[0_14px_38px_-14px_rgba(235,164,99,0.65)] transition-colors hover:bg-[#f5b77a] disabled:cursor-not-allowed disabled:opacity-65"
              >
                {isPending ? (
                  <>
                    <Loader2 className="size-5 animate-spin" aria-hidden />
                    <span>Creando negocio...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="size-5 shrink-0" aria-hidden />
                    <span className="line-clamp-1">Crear {name.trim() || 'negocio'} y entrar</span>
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
