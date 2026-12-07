import { randomUUID } from 'node:crypto'
import { GoogleGenAI, Type } from '@google/genai'
import { AI_LIMITS, FAST_THINKING, nextAttemptSignal } from '@/lib/ai/time-limit'
import { Prisma, type PrismaClient } from '@prisma/client'
import { z } from 'zod'
import { parseOfferingDetails } from '@/lib/catalog/offering-details'
import { extractBusinessFicha } from '@/lib/profile/business-profile-schema'

const MODELS = ['gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-flash-latest']

export const GROUP_AI_CREDIT_COST = 1
export const MIN_DAYS_BETWEEN_GROUP_POSTS = 3
const MIN_COOLDOWN_MS = MIN_DAYS_BETWEEN_GROUP_POSTS * 24 * 60 * 60 * 1000

export const DAY_KEYS = ['lun', 'mar', 'mie', 'jue', 'vie', 'sab', 'dom'] as const
export type DayKey = (typeof DAY_KEYS)[number]

export const DAY_LABELS: Record<DayKey, string> = {
  lun: 'Lun',
  mar: 'Mar',
  mie: 'Mié',
  jue: 'Jue',
  vie: 'Vie',
  sab: 'Sáb',
  dom: 'Dom',
}

export class GroupsError extends Error {
  constructor(
    public readonly code:
      | 'NOT_FOUND'
      | 'DUPLICATE_TEXT'
      | 'NO_CREDITS'
      | 'AI_ERROR'
      | 'INVALID_INPUT',
    message: string,
    public readonly status: number
  ) {
    super(message)
    this.name = 'GroupsError'
  }
}

export const groupPostLogSchema = z.object({
  id: z.string().min(1).max(80),
  publishedAt: z.string(),
  text: z.string().trim().min(1).max(3000),
  offeringId: z.string().optional().nullable(),
})

export const facebookGroupSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().trim().min(2, 'Escribe el nombre del grupo.').max(140),
  url: z
    .string()
    .trim()
    .url('Pega un enlace válido del grupo (https://...)')
    .refine((u) => u.startsWith('http://') || u.startsWith('https://'), 'Solo enlaces http/https'),
  allowedDays: z.array(z.enum(DAY_KEYS)).min(1, 'Elige al menos un día permitido.').max(7),
  allowsLinks: z.boolean().default(true),
  notes: z.string().trim().max(300).optional().nullable(),
  lastPostedAt: z.string().nullable().default(null),
  lastPostedText: z.string().nullable().default(null),
  history: z.array(groupPostLogSchema).max(30).default([]),
})

export const marketplaceLogSchema = z.object({
  publishedAt: z.string(),
  offeringId: z.string().nullable().default(null),
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().min(1).max(3000),
})

export const groupsSettingsSchema = z.object({
  groups: z.array(facebookGroupSchema).max(100).default([]),
  lastPublishedTextGlobal: z.string().nullable().default(null),
  marketplaceHistory: z.array(marketplaceLogSchema).max(30).default([]),
})

export const createGroupInputSchema = z.object({
  name: z.string().trim().min(2, 'Escribe el nombre del grupo.').max(140),
  url: z
    .string()
    .trim()
    .url('Pega un enlace válido del grupo (https://...)')
    .refine((u) => u.startsWith('http://') || u.startsWith('https://'), 'Solo enlaces http/https'),
  allowedDays: z
    .array(z.enum(DAY_KEYS))
    .min(1, 'Elige al menos un día permitido.')
    .max(7)
    .default(['lun', 'mar', 'mie', 'jue', 'vie', 'sab', 'dom']),
  allowsLinks: z.boolean().default(true),
  notes: z.string().trim().max(300).optional().nullable(),
})

export const updateGroupInputSchema = z.object({
  name: z.string().trim().min(2).max(140).optional(),
  url: z
    .string()
    .trim()
    .url('Pega un enlace válido del grupo (https://...)')
    .refine((u) => u.startsWith('http://') || u.startsWith('https://'), 'Solo enlaces http/https')
    .optional(),
  allowedDays: z.array(z.enum(DAY_KEYS)).min(1).max(7).optional(),
  allowsLinks: z.boolean().optional(),
  notes: z.string().trim().max(300).optional().nullable(),
})

export const publishGroupInputSchema = z.object({
  text: z
    .string()
    .trim()
    .min(5, 'Escribe o genera el texto que publicaste.')
    .max(3000),
  offeringId: z.string().uuid().optional().nullable(),
})

export const generateGroupPostInputSchema = z.object({
  offeringId: z.string().uuid().optional().nullable(),
})

export const marketplaceActionInputSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('generate'),
    offeringId: z.string().uuid().optional().nullable(),
  }),
  z.object({
    action: z.literal('mark_published'),
    offeringId: z.string().uuid().optional().nullable(),
    title: z.string().trim().min(2, 'Escribe el título de la publicación.').max(160),
    description: z.string().trim().min(5, 'Escribe la descripción.').max(3000),
  }),
])

export type FacebookGroup = z.infer<typeof facebookGroupSchema>
export type GroupsSettings = z.infer<typeof groupsSettingsSchema>
export type CreateGroupInput = z.input<typeof createGroupInputSchema>
export type UpdateGroupInput = z.input<typeof updateGroupInputSchema>
export type PublishGroupInput = z.input<typeof publishGroupInputSchema>

export interface SuggestedFacebookGroup {
  label: string
  searchUrl: string
}

export interface CazadorPlanHints {
  facebookGroups: SuggestedFacebookGroup[]
  postIdeas: string[]
}

export interface GroupScheduleEvaluation {
  todayKey: DayKey
  dueToday: FacebookGroup[]
  waiting: Array<{
    group: FacebookGroup
    reason: string
    daysRemaining: number
  }>
}

export interface MarketplaceDailyListing {
  offeringId: string | null
  title: string
  price: number | null
  currency: string
  description: string
  imageUrls: string[]
  alreadyPublishedToday: boolean
}

export interface GroupOfferingOption {
  id: string
  name: string
  price: number
  description: string | null
  imageUrls: string[]
}

export function normalizePostText(text: string): string {
  return text.trim().replace(/\s+/g, ' ').toLowerCase()
}

export function getTodayDayKey(timezone: string, now: Date = new Date()): DayKey {
  try {
    const weekday = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone || 'America/Mexico_City',
      weekday: 'short',
    })
      .format(now)
      .toLowerCase()
    if (weekday.startsWith('mon')) return 'lun'
    if (weekday.startsWith('tue')) return 'mar'
    if (weekday.startsWith('wed')) return 'mie'
    if (weekday.startsWith('thu')) return 'jue'
    if (weekday.startsWith('fri')) return 'vie'
    if (weekday.startsWith('sat')) return 'sab'
    return 'dom'
  } catch {
    const map: DayKey[] = ['dom', 'lun', 'mar', 'mie', 'jue', 'vie', 'sab']
    return map[now.getUTCDay()] ?? 'lun'
  }
}

export function getDateKeyInTimezone(timezone: string, date: Date): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone || 'America/Mexico_City',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date)
  } catch {
    return date.toISOString().slice(0, 10)
  }
}

export function extractGroupsSettings(settings: unknown): GroupsSettings {
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
    return { groups: [], lastPublishedTextGlobal: null, marketplaceHistory: [] }
  }
  const rec = settings as Record<string, unknown>
  const parsed = groupsSettingsSchema.safeParse(rec.grupos)
  if (!parsed.success) {
    return { groups: [], lastPublishedTextGlobal: null, marketplaceHistory: [] }
  }
  return parsed.data
}

/**
 * Lee sugerencias de `settings.cazador.plan.facebookGroups` y `settings.cazador.plan.postIdeas`
 * cuando existen (tolerante con strings u objetos).
 */
export function extractCazadorPlanHints(settings: unknown): CazadorPlanHints {
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
    return { facebookGroups: [], postIdeas: [] }
  }
  const root = settings as Record<string, unknown>
  const cazador =
    root.cazador && typeof root.cazador === 'object' && !Array.isArray(root.cazador)
      ? (root.cazador as Record<string, unknown>)
      : null
  const plan =
    cazador?.plan && typeof cazador.plan === 'object' && !Array.isArray(cazador.plan)
      ? (cazador.plan as Record<string, unknown>)
      : null

  if (!plan) return { facebookGroups: [], postIdeas: [] }

  const rawGroups = Array.isArray(plan.facebookGroups) ? plan.facebookGroups : []
  const facebookGroups: SuggestedFacebookGroup[] = []
  const seenLabels = new Set<string>()

  for (const item of rawGroups) {
    let label = ''
    let customUrl = ''
    if (typeof item === 'string') {
      label = item.trim()
    } else if (item && typeof item === 'object') {
      const obj = item as Record<string, unknown>
      label = String(obj.name ?? obj.query ?? obj.label ?? '').trim()
      if (typeof obj.url === 'string' && obj.url.startsWith('http')) {
        customUrl = obj.url.trim()
      }
    }
    if (!label || seenLabels.has(label.toLowerCase())) continue
    seenLabels.add(label.toLowerCase())
    facebookGroups.push({
      label,
      searchUrl:
        customUrl || `https://www.facebook.com/search/groups/?q=${encodeURIComponent(label)}`,
    })
  }

  const rawIdeas = Array.isArray(plan.postIdeas) ? plan.postIdeas : []
  const postIdeas: string[] = []
  for (const idea of rawIdeas) {
    if (typeof idea === 'string' && idea.trim()) {
      postIdeas.push(idea.trim())
    } else if (idea && typeof idea === 'object') {
      const obj = idea as Record<string, unknown>
      const text = [obj.title, obj.text, obj.message, obj.idea]
        .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
        .join(' — ')
      if (text) postIdeas.push(text)
    }
  }

  return { facebookGroups, postIdeas }
}

/**
 * Decide a qué grupos toca publicar hoy:
 * - Solo si hoy está en `allowedDays`
 * - Y no se ha publicado en ese grupo en menos de 3 días (72 h)
 */
export function evaluateGroupsForToday(
  groups: readonly FacebookGroup[],
  timezone: string,
  now: Date = new Date()
): GroupScheduleEvaluation {
  const todayKey = getTodayDayKey(timezone, now)
  const dueToday: FacebookGroup[] = []
  const waiting: GroupScheduleEvaluation['waiting'] = []

  for (const group of groups) {
    const allowedToday = group.allowedDays.includes(todayKey)
    let daysRemaining = 0

    if (group.lastPostedAt) {
      const last = new Date(group.lastPostedAt)
      if (!Number.isNaN(last.getTime())) {
        const elapsed = now.getTime() - last.getTime()
        if (elapsed < MIN_COOLDOWN_MS) {
          daysRemaining = Math.max(1, Math.ceil((MIN_COOLDOWN_MS - elapsed) / (24 * 60 * 60 * 1000)))
        }
      }
    }

    if (daysRemaining > 0) {
      waiting.push({
        group,
        reason: `Publicado recientemente (espera ${daysRemaining} día${daysRemaining === 1 ? '' : 's'})`,
        daysRemaining,
      })
    } else if (!allowedToday) {
      waiting.push({
        group,
        reason: `Solo permite publicar: ${group.allowedDays.map((d) => DAY_LABELS[d]).join(', ')}`,
        daysRemaining: 0,
      })
    } else {
      dueToday.push(group)
    }
  }

  // Priorizar los que nunca se han publicado o llevan más tiempo sin publicar
  dueToday.sort((a, b) => {
    if (!a.lastPostedAt && !b.lastPostedAt) return a.name.localeCompare(b.name)
    if (!a.lastPostedAt) return -1
    if (!b.lastPostedAt) return 1
    return new Date(a.lastPostedAt).getTime() - new Date(b.lastPostedAt).getTime()
  })

  return { todayKey, dueToday, waiting }
}

export function pickMarketplaceDailyListing(params: {
  businessName: string
  currency: string
  timezone: string
  offerings: GroupOfferingOption[]
  marketplaceHistory: GroupsSettings['marketplaceHistory']
  now?: Date
}): MarketplaceDailyListing | null {
  const { businessName, currency, timezone, offerings, marketplaceHistory } = params
  const now = params.now ?? new Date()
  if (offerings.length === 0) return null

  const todayKey = getDateKeyInTimezone(timezone, now)
  const alreadyPublishedToday = marketplaceHistory.some(
    (entry) => getDateKeyInTimezone(timezone, new Date(entry.publishedAt)) === todayKey
  )

  const recentIds = new Set(marketplaceHistory.slice(0, 5).map((h) => h.offeringId).filter(Boolean))
  const withPhotos = offerings.filter((o) => o.imageUrls.length > 0)
  const pool = withPhotos.length > 0 ? withPhotos : offerings
  const freshPool = pool.filter((o) => !recentIds.has(o.id))
  const candidates = freshPool.length > 0 ? freshPool : pool

  // Rotación determinística por día para que cada día sugiera un producto fresco
  const daySeed = Number(todayKey.replace(/-/g, '')) || 0
  const chosen = candidates[daySeed % candidates.length] ?? candidates[0]

  const descriptionParts = [
    chosen.description?.trim() || `${chosen.name} disponible en ${businessName}.`,
    `Precio: $${chosen.price} ${currency}.`,
    'Escríbeme por mensaje para confirmar disponibilidad y entrega.',
  ]

  return {
    offeringId: chosen.id,
    title: chosen.name.slice(0, 120),
    price: chosen.price,
    currency,
    description: descriptionParts.join('\n\n'),
    imageUrls: chosen.imageUrls,
    alreadyPublishedToday,
  }
}

async function saveGroupsSettings(
  db: PrismaClient,
  businessId: string,
  updater: (current: GroupsSettings) => GroupsSettings
): Promise<GroupsSettings> {
  const biz = await db.business.findUnique({
    where: { id: businessId },
    select: { id: true, settings: true },
  })
  if (!biz) {
    throw new GroupsError('NOT_FOUND', 'No se encontró el negocio activo.', 404)
  }

  const existingRoot =
    biz.settings && typeof biz.settings === 'object' && !Array.isArray(biz.settings)
      ? (biz.settings as Record<string, unknown>)
      : {}
  const current = extractGroupsSettings(existingRoot)
  const next = groupsSettingsSchema.parse(updater(current))

  await db.business.update({
    where: { id: biz.id },
    data: {
      settings: {
        ...existingRoot,
        grupos: next,
      } as Prisma.InputJsonValue,
    },
  })

  return next
}

export async function getGroupsDashboardData(
  db: PrismaClient,
  businessId: string,
  now: Date = new Date()
) {
  const [business, offerings] = await Promise.all([
    db.business.findUnique({
      where: { id: businessId },
      select: {
        id: true,
        name: true,
        slug: true,
        currency: true,
        timezone: true,
        settings: true,
      },
    }),
    db.offering.findMany({
      where: { businessId, isActive: true },
      orderBy: [{ createdAt: 'desc' }],
      take: 60,
      select: {
        id: true,
        name: true,
        price: true,
        description: true,
        imageUrls: true,
      },
    }),
  ])

  if (!business) {
    throw new GroupsError('NOT_FOUND', 'No se encontró el negocio activo.', 404)
  }

  const groupsSettings = extractGroupsSettings(business.settings)
  const cazadorHints = extractCazadorPlanHints(business.settings)
  const schedule = evaluateGroupsForToday(groupsSettings.groups, business.timezone, now)

  const offeringOptions: GroupOfferingOption[] = offerings.map((o) => ({
    id: o.id,
    name: o.name,
    price: Number(o.price),
    description: o.description,
    imageUrls: o.imageUrls,
  }))

  const marketplaceDaily = pickMarketplaceDailyListing({
    businessName: business.name,
    currency: business.currency,
    timezone: business.timezone,
    offerings: offeringOptions,
    marketplaceHistory: groupsSettings.marketplaceHistory,
    now,
  })

  return {
    business: {
      name: business.name,
      slug: business.slug,
      currency: business.currency,
      timezone: business.timezone,
    },
    groups: groupsSettings.groups,
    schedule,
    suggestedGroups: cazadorHints.facebookGroups,
    postIdeas: cazadorHints.postIdeas,
    offerings: offeringOptions,
    marketplaceDaily,
    marketplaceHistory: groupsSettings.marketplaceHistory,
  }
}

export async function addFacebookGroup(
  db: PrismaClient,
  businessId: string,
  raw: CreateGroupInput
): Promise<FacebookGroup> {
  const input = createGroupInputSchema.parse(raw)
  const created: FacebookGroup = {
    id: randomUUID(),
    name: input.name,
    url: input.url,
    allowedDays: Array.from(new Set(input.allowedDays)),
    allowsLinks: input.allowsLinks,
    notes: input.notes || null,
    lastPostedAt: null,
    lastPostedText: null,
    history: [],
  }

  await saveGroupsSettings(db, businessId, (current) => ({
    ...current,
    groups: [created, ...current.groups],
  }))

  return created
}

export async function updateFacebookGroup(
  db: PrismaClient,
  businessId: string,
  groupId: string,
  raw: UpdateGroupInput
): Promise<FacebookGroup> {
  const input = updateGroupInputSchema.parse(raw)
  let updatedGroup: FacebookGroup | null = null

  await saveGroupsSettings(db, businessId, (current) => {
    const found = current.groups.find((g) => g.id === groupId)
    if (!found) {
      throw new GroupsError('NOT_FOUND', 'No se encontró ese grupo.', 404)
    }
    updatedGroup = {
      ...found,
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.url !== undefined ? { url: input.url } : {}),
      ...(input.allowedDays !== undefined
        ? { allowedDays: Array.from(new Set(input.allowedDays)) }
        : {}),
      ...(input.allowsLinks !== undefined ? { allowsLinks: input.allowsLinks } : {}),
      ...(input.notes !== undefined ? { notes: input.notes || null } : {}),
    }
    return {
      ...current,
      groups: current.groups.map((g) => (g.id === groupId ? updatedGroup! : g)),
    }
  })

  return updatedGroup!
}

export async function deleteFacebookGroup(
  db: PrismaClient,
  businessId: string,
  groupId: string
): Promise<void> {
  await saveGroupsSettings(db, businessId, (current) => {
    const exists = current.groups.some((g) => g.id === groupId)
    if (!exists) {
      throw new GroupsError('NOT_FOUND', 'No se encontró ese grupo.', 404)
    }
    return {
      ...current,
      groups: current.groups.filter((g) => g.id !== groupId),
    }
  })
}

export async function markGroupAsPublished(
  db: PrismaClient,
  businessId: string,
  groupId: string,
  raw: PublishGroupInput,
  now: Date = new Date()
): Promise<FacebookGroup> {
  const input = publishGroupInputSchema.parse(raw)
  const normalized = normalizePostText(input.text)
  let savedGroup: FacebookGroup | null = null

  await saveGroupsSettings(db, businessId, (current) => {
    const group = current.groups.find((g) => g.id === groupId)
    if (!group) {
      throw new GroupsError('NOT_FOUND', 'No se encontró ese grupo.', 404)
    }

    if (
      (group.lastPostedText && normalizePostText(group.lastPostedText) === normalized) ||
      (current.lastPublishedTextGlobal &&
        normalizePostText(current.lastPublishedTextGlobal) === normalized)
    ) {
      throw new GroupsError(
        'DUPLICATE_TEXT',
        'No repitas exactamente el mismo texto dos veces seguidas. Genera o cambia unas líneas antes de publicar.',
        409
      )
    }

    const publishedIso = now.toISOString()
    const logEntry = {
      id: randomUUID(),
      publishedAt: publishedIso,
      text: input.text,
      offeringId: input.offeringId ?? null,
    }

    savedGroup = {
      ...group,
      lastPostedAt: publishedIso,
      lastPostedText: input.text,
      history: [logEntry, ...group.history].slice(0, 30),
    }

    return {
      ...current,
      lastPublishedTextGlobal: input.text,
      groups: current.groups.map((g) => (g.id === groupId ? savedGroup! : g)),
    }
  })

  return savedGroup!
}

export async function markMarketplaceAsPublished(
  db: PrismaClient,
  businessId: string,
  raw: { offeringId?: string | null; title: string; description: string },
  now: Date = new Date()
) {
  const parsed = marketplaceLogSchema.parse({
    publishedAt: now.toISOString(),
    offeringId: raw.offeringId ?? null,
    title: raw.title,
    description: raw.description,
  })

  const next = await saveGroupsSettings(db, businessId, (current) => ({
    ...current,
    marketplaceHistory: [parsed, ...current.marketplaceHistory].slice(0, 30),
  }))

  return next.marketplaceHistory
}

const GROUP_POST_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    text: {
      type: Type.STRING,
      description: 'Publicación natural, variada y lista para pegar en un grupo de Facebook',
    },
  },
  required: ['text'],
}

const MARKETPLACE_POST_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING, description: 'Título claro y atractivo para Facebook Marketplace (máximo 90 caracteres)' },
    description: { type: Type.STRING, description: 'Descripción clara con precio, estado, entrega y llamado a escribir' },
  },
  required: ['title', 'description'],
}

async function defaultGroupTextGenerator(prompt: string): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) throw new Error('Falta GEMINI_API_KEY')
  const ai = new GoogleGenAI({ apiKey })

  let lastError: unknown
  const startedAt = Date.now()
  for (const model of MODELS) {
    const abortSignal = nextAttemptSignal(startedAt, AI_LIMITS.text)
    if (!abortSignal) break
    try {
      const res = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: GROUP_POST_SCHEMA,
          temperature: 0.7,
          thinkingConfig: FAST_THINKING,
          abortSignal,
        },
      })
      if (res.text) {
        const parsed = JSON.parse(res.text) as { text?: string }
        if (parsed.text?.trim()) return parsed.text.trim()
      }
    } catch (err) {
      lastError = err
    }
  }
  throw lastError instanceof Error ? lastError : new Error('No se pudo generar el texto.')
}

async function defaultMarketplaceGenerator(
  prompt: string
): Promise<{ title: string; description: string }> {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) throw new Error('Falta GEMINI_API_KEY')
  const ai = new GoogleGenAI({ apiKey })

  let lastError: unknown
  const startedAt = Date.now()
  for (const model of MODELS) {
    const abortSignal = nextAttemptSignal(startedAt, AI_LIMITS.text)
    if (!abortSignal) break
    try {
      const res = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: MARKETPLACE_POST_SCHEMA,
          temperature: 0.6,
          thinkingConfig: FAST_THINKING,
          abortSignal,
        },
      })
      if (res.text) {
        const parsed = JSON.parse(res.text) as { title?: string; description?: string }
        if (parsed.title?.trim() && parsed.description?.trim()) {
          return { title: parsed.title.trim(), description: parsed.description.trim() }
        }
      }
    } catch (err) {
      lastError = err
    }
  }
  throw lastError instanceof Error ? lastError : new Error('No se pudo generar la publicación.')
}

export interface GroupAiDeps {
  charge: (cost: number) => Promise<{ ok: true } | { ok: false; error: string; status: 401 | 402 }>
  refund: () => Promise<void>
  generateGroupText?: (prompt: string) => Promise<string>
  generateMarketplace?: (prompt: string) => Promise<{ title: string; description: string }>
}

export async function generateGroupPostWithAi(
  db: PrismaClient,
  businessId: string,
  groupId: string,
  raw: { offeringId?: string | null; storeBaseUrl?: string },
  deps: GroupAiDeps
): Promise<{
  text: string
  offeringId: string | null
  imageUrls: string[]
  creditsBalance: number
}> {
  const parsed = generateGroupPostInputSchema.parse({ offeringId: raw.offeringId ?? null })

  const [business, offerings] = await Promise.all([
    db.business.findUnique({
      where: { id: businessId },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        tone: true,
        serviceAreas: true,
        currency: true,
        settings: true,
      },
    }),
    db.offering.findMany({
      where: { businessId, isActive: true },
      orderBy: [{ createdAt: 'desc' }],
      take: 25,
      select: {
        id: true,
        name: true,
        description: true,
        price: true,
        imageUrls: true,
        details: true,
      },
    }),
  ])

  if (!business) {
    throw new GroupsError('NOT_FOUND', 'No se encontró el negocio activo.', 404)
  }

  const groupsSettings = extractGroupsSettings(business.settings)
  const group = groupsSettings.groups.find((g) => g.id === groupId)
  if (!group) {
    throw new GroupsError('NOT_FOUND', 'No se encontró ese grupo.', 404)
  }

  const selectedOffering = parsed.offeringId
    ? offerings.find((o) => o.id === parsed.offeringId) ?? null
    : offerings[0] ?? null

  const cazadorHints = extractCazadorPlanHints(business.settings)
  const ficha = extractBusinessFicha(business.settings)

  const avoidTexts = [group.lastPostedText, groupsSettings.lastPublishedTextGlobal].filter(
    (t): t is string => Boolean(t?.trim())
  )

  const catalogBlock = offerings
    .slice(0, 10)
    .map((o) => {
      const details = parseOfferingDetails(o.details)
      const extras = [
        details?.condition ? `Estado: ${details.condition}` : '',
        details?.facts.slice(0, 3).join(', '),
      ]
        .filter(Boolean)
        .join(' | ')
      return `- ${o.name} ($${Number(o.price)} ${business.currency})${extras ? ` — ${extras}` : ''}`
    })
    .join('\n')

  const cleanBase = raw.storeBaseUrl?.trim().replace(/\/+$/, '') || ''
  const storeLink = cleanBase ? `${cleanBase}/t/${business.slug}` : `/t/${business.slug}`

  const prompt = `Escribe una publicación natural y distinta para el grupo de Facebook "${group.name}".
Negocio: "${business.name}". ${business.description ?? ''}
Tono: ${business.tone ?? 'Cercano, honesto y claro'}
Zonas: ${business.serviceAreas.join(', ') || 'Local'}
${ficha?.delivery ? `Entregas: ${ficha.delivery}\n` : ''}${ficha?.paymentMethods ? `Pagos: ${ficha.paymentMethods}\n` : ''}
${selectedOffering ? `Artículo principal a destacar: ${selectedOffering.name} ($${Number(selectedOffering.price)} ${business.currency}) ${selectedOffering.description ?? ''}\n` : ''}
CATÁLOGO DISPONIBLE:
${catalogBlock || '(Sin productos cargados aún)'}
${cazadorHints.postIdeas.length > 0 ? `\nIDEAS DE PUBLICACIÓN DEL PLAN:\n${cazadorHints.postIdeas.slice(0, 5).map((i) => `- ${i}`).join('\n')}\n` : ''}
REGLAS DEL GRUPO:
- ${group.allowsLinks ? `El grupo SÍ acepta enlaces: puedes incluir el catálogo ${storeLink}` : 'El grupo NO acepta enlaces: NO pongas ninguna URL, dominio ni enlace en el texto; invita a comentar o mandar mensaje.'}
${group.notes ? `- Notas del grupo: ${group.notes}` : ''}
- Nunca repitas ni copies ninguno de estos textos anteriores:
${avoidTexts.length > 0 ? avoidTexts.map((t) => `  * ${t.slice(0, 240)}`).join('\n') : '  (Sin textos anteriores)'}
- Escribe en español natural (máximo 8 líneas), sin parecer spam ni bot, solo con precios reales de arriba.

Responde solo con el JSON pedido.`

  const chargeRes = await deps.charge(GROUP_AI_CREDIT_COST)
  if (!chargeRes.ok) {
    throw new GroupsError('NO_CREDITS', chargeRes.error, chargeRes.status)
  }

  let text: string
  try {
    const gen = deps.generateGroupText ?? defaultGroupTextGenerator
    text = await gen(prompt)
  } catch {
    await deps.refund()
    throw new GroupsError(
      'AI_ERROR',
      'No se pudo generar el texto en este momento. Se devolvió tu crédito.',
      502
    )
  }

  // Garantizar que si el grupo NO permite enlaces no quede ninguna URL accidental
  if (!group.allowsLinks) {
    text = text.replace(/https?:\/\/\S+/gi, '').replace(/\s{2,}/g, ' ').trim()
  }

  // Garantizar que nunca sea idéntico al último texto publicado
  const normalizedNew = normalizePostText(text)
  if (avoidTexts.some((prev) => normalizePostText(prev) === normalizedNew)) {
    text = `${text}\n\nDisponible hoy en ${business.name}. Escríbeme si te interesa.`
  }

  const updated = await db.business.findUnique({
    where: { id: businessId },
    select: { creditsBalance: true },
  })

  return {
    text,
    offeringId: selectedOffering?.id ?? null,
    imageUrls: selectedOffering?.imageUrls ?? [],
    creditsBalance: updated?.creditsBalance ?? 0,
  }
}

export async function generateMarketplacePostWithAi(
  db: PrismaClient,
  businessId: string,
  offeringId: string | null | undefined,
  deps: GroupAiDeps
): Promise<{
  offeringId: string | null
  title: string
  price: number | null
  description: string
  imageUrls: string[]
  creditsBalance: number
}> {
  const [business, offerings] = await Promise.all([
    db.business.findUnique({
      where: { id: businessId },
      select: {
        id: true,
        name: true,
        description: true,
        serviceAreas: true,
        currency: true,
        settings: true,
      },
    }),
    db.offering.findMany({
      where: { businessId, isActive: true },
      orderBy: [{ createdAt: 'desc' }],
      take: 25,
      select: {
        id: true,
        name: true,
        description: true,
        price: true,
        imageUrls: true,
        details: true,
      },
    }),
  ])

  if (!business) {
    throw new GroupsError('NOT_FOUND', 'No se encontró el negocio activo.', 404)
  }

  const selected = offeringId
    ? offerings.find((o) => o.id === offeringId) ?? null
    : offerings.find((o) => o.imageUrls.length > 0) ?? offerings[0] ?? null

  if (!selected) {
    throw new GroupsError(
      'INVALID_INPUT',
      'Agrega al menos un artículo activo en tu catálogo para generar la publicación de Marketplace.',
      400
    )
  }

  const ficha = extractBusinessFicha(business.settings)
  const details = parseOfferingDetails(selected.details)

  const prompt = `Genera una publicación clara y vendedora para Facebook Marketplace.
Negocio: "${business.name}"
Producto: "${selected.name}"
Precio real: $${Number(selected.price)} ${business.currency}
Descripción: ${selected.description ?? 'Sin descripción extra'}
${details?.condition ? `Estado: ${details.condition}\n` : ''}${details?.facts.length ? `Datos clave: ${details.facts.join(', ')}\n` : ''}${ficha?.delivery ? `Entregas: ${ficha.delivery}\n` : ''}${ficha?.paymentMethods ? `Pagos: ${ficha.paymentMethods}\n` : ''}Zonas: ${business.serviceAreas.join(', ') || 'Local'}

REGLAS:
- Título claro y directo para búsquedas en Marketplace (máximo 80 caracteres).
- Descripción honesta en español sencillo con lo importante (estado, qué incluye, entregas y pagos).
- No inventes datos ni garantías que no estén arriba.

Responde solo con el JSON pedido.`

  const chargeRes = await deps.charge(GROUP_AI_CREDIT_COST)
  if (!chargeRes.ok) {
    throw new GroupsError('NO_CREDITS', chargeRes.error, chargeRes.status)
  }

  let out: { title: string; description: string }
  try {
    const gen = deps.generateMarketplace ?? defaultMarketplaceGenerator
    out = await gen(prompt)
  } catch {
    await deps.refund()
    throw new GroupsError(
      'AI_ERROR',
      'No se pudo generar la publicación de Marketplace. Se devolvió tu crédito.',
      502
    )
  }

  const updated = await db.business.findUnique({
    where: { id: businessId },
    select: { creditsBalance: true },
  })

  return {
    offeringId: selected.id,
    title: out.title,
    price: Number(selected.price),
    description: out.description,
    imageUrls: selected.imageUrls,
    creditsBalance: updated?.creditsBalance ?? 0,
  }
}
