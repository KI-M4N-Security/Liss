// Liss Sales Copilot — persistent Business Profile.
// Our offer and positioning are constant across every meeting, so we store them once
// and inject them into every prompt. This makes Liss specific even with zero document uploads.
// Stored in localStorage (client, synced to Supabase by lib/cloudSync) and passed to the API via the `x-business` header (base64 JSON).

import { markSettingsChanged } from './syncEvents'

export interface BusinessProfile {
  /** who we are */
  seller: string
  /** what we sell, in plain words */
  offer: string
  /** price framing we want Liss to use */
  pricing: string
  /** what's included in the setup + monthly */
  included: string
  /** positioning / why us */
  positioning: string
  /** tone rules for any copy Liss drafts */
  tone: string
  /** default meeting language */
  language: 'es' | 'en'
}

export const DEFAULT_BUSINESS_PROFILE: BusinessProfile = {
  seller: 'Fran — diseño y gestión de webs para negocios locales (Dénia / Marina Alta).',
  offer:
    'Rediseño de la web del negocio con un preview personalizado hecho a medida antes de contratar, ' +
    'más mantenimiento y mejoras continuas en un retainer mensual. Para inmobiliarias: Paradax, un SaaS propio.',
  pricing: '€450 de setup inicial + €49/mes de retainer (restaurantes). Paradax: precio por agencia, configurable.',
  included:
    'Diseño a medida, puesta en marcha, hosting y dominio gestionados, cambios y mejoras mensuales, ' +
    'soporte directo. El cliente no toca nada técnico: nos encargamos nosotros.',
  positioning:
    'Trato directo y cercano, resultados visibles (ya ven el preview antes de pagar), sin ataduras de agencia grande, ' +
    'rapidez y una persona real detrás. Competimos contra "el primo que lo hace gratis", plantillas genéricas y agencias caras y lentas.',
  tone:
    'Humano y natural, en español de España. Sin urgencias falsas, sin superlativos, sin emojis. ' +
    'Una sola llamada a la acción. Solo hechos reales. Nada de spam ni presión.',
  language: 'es',
}

const STORAGE_KEY = 'liss-business-profile'

export function loadBusinessProfile(): BusinessProfile {
  if (typeof window === 'undefined') return DEFAULT_BUSINESS_PROFILE
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_BUSINESS_PROFILE
    const parsed = JSON.parse(raw)
    return { ...DEFAULT_BUSINESS_PROFILE, ...parsed }
  } catch {
    return DEFAULT_BUSINESS_PROFILE
  }
}

export function saveBusinessProfile(profile: BusinessProfile): void {
  if (typeof window === 'undefined') return
  localStorage.setItem(STORAGE_KEY, JSON.stringify(profile))
  markSettingsChanged()
}

/** Render the profile as a compact prompt fragment. */
export function profileToPrompt(profile: BusinessProfile): string {
  return [
    'PERFIL DE NEGOCIO (contexto fijo, úsalo en cada respuesta):',
    `- Quién vende: ${profile.seller}`,
    `- Qué vendemos: ${profile.offer}`,
    `- Precio: ${profile.pricing}`,
    `- Incluye: ${profile.included}`,
    `- Posicionamiento / por qué nosotros: ${profile.positioning}`,
    `- Tono para cualquier texto que redactes: ${profile.tone}`,
  ].join('\n')
}

/** Encode for the x-business request header (handles unicode safely). */
export function encodeBusinessHeader(profile: BusinessProfile): string {
  try {
    const json = JSON.stringify(profile)
    if (typeof window !== 'undefined' && typeof window.btoa === 'function') {
      // encodeURIComponent → percent-escape → bytes, so btoa never chokes on unicode
      return window.btoa(unescape(encodeURIComponent(json)))
    }
    return Buffer.from(json, 'utf-8').toString('base64')
  } catch {
    return ''
  }
}

/** Decode on the server. Returns null on any problem. */
export function decodeBusinessHeader(header: string | null | undefined): BusinessProfile | null {
  if (!header) return null
  try {
    const json = Buffer.from(header, 'base64').toString('utf-8')
    const parsed = JSON.parse(json)
    return { ...DEFAULT_BUSINESS_PROFILE, ...parsed }
  } catch {
    return null
  }
}
