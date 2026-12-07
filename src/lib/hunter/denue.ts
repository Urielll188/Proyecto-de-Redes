/** Directorio oficial de negocios del INEGI (DENUE). */

// El orden es la clave oficial de cada entidad: Aguascalientes = 01.
export const STATES = [
  'Aguascalientes', 'Baja California', 'Baja California Sur', 'Campeche', 'Coahuila', 'Colima', 'Chiapas', 'Chihuahua',
  'Ciudad de México', 'Durango', 'Guanajuato', 'Guerrero', 'Hidalgo', 'Jalisco', 'Estado de México', 'Michoacán', 'Morelos',
  'Nayarit', 'Nuevo León', 'Oaxaca', 'Puebla', 'Querétaro', 'Quintana Roo', 'San Luis Potosí', 'Sinaloa', 'Sonora', 'Tabasco',
  'Tamaulipas', 'Tlaxcala', 'Veracruz', 'Yucatán', 'Zacatecas',
] as const

export interface Prospect {
  phone: string
  name: string
  address: string
  area: string
}

const PAGE = 500
const plain = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Convierte la respuesta del INEGI en prospectos con teléfono mexicano válido, sin repetidos. */
export function parseDenue(data: unknown, municipality = ''): Prospect[] {
  if (!Array.isArray(data)) return []
  const found = new Map<string, Prospect>()
  for (const item of data as Record<string, unknown>[]) {
    const text = (key: string) => String(item?.[key] ?? '').trim()
    const digits = text('Telefono').replace(/\D/g, '').slice(-10)
    const area = text('Ubicacion').replace(/\s+/g, ' ')
    if (digits.length !== 10 || !text('Nombre')) continue
    if (municipality && !plain(area).includes(plain(municipality.trim()))) continue
    const phone = `52${digits}`
    if (found.has(phone)) continue
    const address = [text('Calle'), text('Num_Exterior'), text('Colonia')].filter(Boolean).join(' ')
    found.set(phone, { phone, name: text('Nombre').slice(0, 120), address, area })
  }
  return [...found.values()]
}

export async function searchDenue(query: string, stateCode: string, municipality: string, token: string): Promise<Prospect[]> {
  const path = [query, stateCode, 1, PAGE, token].map((part) => encodeURIComponent(part)).join('/')
  const res = await fetch(`https://www.inegi.org.mx/app/api/denue/v1/consulta/BuscarEntidad/${path}`, { signal: AbortSignal.timeout(25_000) })
  if (!res.ok) throw new Error(`INEGI respondió ${res.status}`)
  return parseDenue(await res.json().catch(() => []), municipality)
}
