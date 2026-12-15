// Speech-to-text chain, cheapest first (server only).
//
//   local     faster-whisper on this PC (`npm run stt`)        free, private
//   groq      Groq whisper-large-v3-turbo (GROQ_API_KEY)       free tier: 20 req/min, 2 h audio/hour
//   deepgram  Deepgram (DEEPGRAM_API_KEY)                       paid credit — kept as the reserve
//   openrouter OpenRouter whisper-1 (OPENROUTER_API_KEY)        paid, last resort
//
// Order can be changed with STT_ORDER=local,groq,deepgram,openrouter.
// A provider that fails is skipped for a while instead of costing a timeout per sentence:
// rate limit → until it resets, no credit / bad key → 6 h, anything else → 30 s.
// Usage (audio seconds per provider) is counted so the "Listo para llamar" panel can show where
// the minutes go. State lives on globalThis so every route in the process sees the same numbers.

export type SttSource = 'local' | 'groq' | 'deepgram' | 'openrouter'

export const STT_SOURCES: SttSource[] = ['local', 'groq', 'deepgram', 'openrouter']

interface SttState {
  skipUntil: Partial<Record<SttSource, number>>
  reason: Partial<Record<SttSource, string>>
  seconds: Partial<Record<SttSource, number>>
  count: Partial<Record<SttSource, number>>
  since: number
}

const g = globalThis as unknown as { __lissStt?: SttState }

function state(): SttState {
  if (!g.__lissStt) g.__lissStt = { skipUntil: {}, reason: {}, seconds: {}, count: {}, since: Date.now() }
  return g.__lissStt
}

export interface SttInput {
  audio: Buffer
  mime: string
  /** 'es', 'es-ES'… */
  language: string
  /** names the model would otherwise misspell (business, client, catalog) */
  prompt: string
}

export interface SttResult {
  text: string
  source: SttSource
  ms: number
  confidence: number
  words?: unknown[]
}

class SkipError extends Error {
  skipMs: number
  why: string
  constructor(skipMs: number, why: string) {
    super(why)
    this.skipMs = skipMs
    this.why = why
  }
}

// Whisper's classic hallucinations on silence/noise (Spanish YouTube subtitles, mostly).
const HALLUCINATIONS = /(subt[ií]tulos (realizados )?por|amara\.org|gracias por ver|suscr[ií]bete|no olvides suscribirte|www\.|\.com\b|m[uú]sica de fondo|\[m[uú]sica\])/i

// What Whisper says when there is nothing to say.
const STOCK_FILLER = /^[¡¿\s]*(muchas )?(gracias|adi[oó]s|hasta luego|hasta la pr[oó]xima|chao|bye|thank you|thanks)( por (ver|vernos|su atenci[oó]n))?[.!?\s]*$/i

function extFor(mime: string): string {
  if (mime.includes('ogg')) return 'ogg'
  if (mime.includes('wav')) return 'wav'
  if (mime.includes('mp4') || mime.includes('m4a')) return 'm4a'
  if (mime.includes('mpeg') || mime.includes('mp3')) return 'mp3'
  return 'webm'
}

function configured(source: SttSource): boolean {
  switch (source) {
    case 'local': return !!process.env.STT_LOCAL_URL
    case 'groq': return !!process.env.GROQ_API_KEY
    case 'deepgram': return !!process.env.DEEPGRAM_API_KEY
    case 'openrouter': return !!process.env.OPENROUTER_API_KEY
  }
}

function order(): SttSource[] {
  const raw = (process.env.STT_ORDER || '').split(',').map((s) => s.trim()).filter(Boolean)
  const picked = raw.filter((s): s is SttSource => (STT_SOURCES as string[]).includes(s))
  return picked.length ? picked : STT_SOURCES
}

function skipFor(status: number, retryAfter: string | null): SkipError {
  if (status === 429) {
    const secs = Number(retryAfter)
    return new SkipError((Number.isFinite(secs) && secs > 0 ? secs : 60) * 1000, 'límite gratuito alcanzado')
  }
  if (status === 402) return new SkipError(6 * 3600_000, 'sin crédito')
  if (status === 401 || status === 403) return new SkipError(6 * 3600_000, 'clave no válida')
  return new SkipError(30_000, `error ${status}`)
}

// --- providers -------------------------------------------------------------------------------

async function viaLocal(i: SttInput): Promise<{ text: string; seconds: number; confidence: number }> {
  const base = process.env.STT_LOCAL_URL!.replace(/\/$/, '')
  const qs = new URLSearchParams({ lang: i.language.slice(0, 2), ...(i.prompt ? { prompt: i.prompt } : {}) })
  let res: Response
  try {
    res = await fetch(`${base}/transcribe?${qs}`, {
      method: 'POST',
      headers: { 'Content-Type': i.mime },
      body: new Uint8Array(i.audio),
      signal: AbortSignal.timeout(12000),
    })
  } catch {
    throw new SkipError(30_000, 'apagado')
  }
  if (!res.ok) throw new SkipError(30_000, `error ${res.status}`)
  const data = await res.json()
  return { text: String(data.text || '').trim(), seconds: Number(data.duration) || 0, confidence: 0.9 }
}

async function viaGroq(i: SttInput): Promise<{ text: string; seconds: number; confidence: number }> {
  const form = new FormData()
  form.append('file', new Blob([new Uint8Array(i.audio)], { type: i.mime }), `chunk.${extFor(i.mime)}`)
  form.append('model', process.env.GROQ_STT_MODEL || 'whisper-large-v3-turbo')
  form.append('language', i.language.slice(0, 2))
  form.append('response_format', 'verbose_json')
  form.append('temperature', '0')
  if (i.prompt) form.append('prompt', i.prompt.slice(0, 600))
  const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
    body: form,
    signal: AbortSignal.timeout(10000),
  })
  if (!res.ok) {
    console.warn('[stt] Groq returned', res.status, (await res.text()).slice(0, 160))
    throw skipFor(res.status, res.headers.get('retry-after'))
  }
  const data = await res.json()
  // drop segments Whisper itself thinks are silence, and the usual subtitle hallucinations
  // Groq's no_speech_prob is always 0, but on silence/noise turbo answers a stock "Gracias." with low
  // confidence (avg_logprob ≈ -0.3…-0.4; real speech ≈ -0.05): drop stock fillers only when unsure.
  const segs: { text?: string; no_speech_prob?: number; avg_logprob?: number }[] = Array.isArray(data.segments) ? data.segments : []
  const text = segs.length
    ? segs
        .filter((s) => (s.no_speech_prob ?? 0) < 0.6 && !HALLUCINATIONS.test(s.text || ''))
        .filter((s) => !(STOCK_FILLER.test((s.text || '').trim()) && (s.avg_logprob ?? 0) < -0.2))
        .map((s) => (s.text || '').trim())
        .filter(Boolean)
        .join(' ')
    : HALLUCINATIONS.test(String(data.text || '')) ? '' : String(data.text || '').trim()
  return { text, seconds: Number(data.duration) || 0, confidence: 0.9 }
}

async function viaDeepgram(i: SttInput): Promise<{ text: string; seconds: number; confidence: number; words?: unknown[] }> {
  const params = new URLSearchParams({
    model: process.env.DEEPGRAM_MODEL || 'nova-2',
    language: i.language,
    smart_format: 'true',
    punctuate: 'true',
  })
  const res = await fetch(`https://api.deepgram.com/v1/listen?${params}`, {
    method: 'POST',
    headers: { Authorization: `Token ${process.env.DEEPGRAM_API_KEY}`, 'Content-Type': i.mime },
    body: new Uint8Array(i.audio),
    signal: AbortSignal.timeout(10000),
  })
  if (!res.ok) {
    console.warn('[stt] Deepgram returned', res.status, (await res.text()).slice(0, 160))
    throw skipFor(res.status, res.headers.get('retry-after'))
  }
  const data = await res.json()
  const alt = data.results?.channels?.[0]?.alternatives?.[0]
  return {
    text: String(alt?.transcript || '').trim(),
    seconds: Number(data.metadata?.duration) || 0,
    confidence: Number(alt?.confidence) || 0,
    words: alt?.words || [],
  }
}

async function viaOpenRouter(i: SttInput): Promise<{ text: string; seconds: number; confidence: number }> {
  const form = new FormData()
  form.append('model', 'openai/whisper-1')
  form.append('language', i.language.slice(0, 2))
  if (i.prompt) form.append('prompt', i.prompt.slice(0, 600))
  form.append('file', new Blob([new Uint8Array(i.audio)], { type: i.mime }), `chunk.${extFor(i.mime)}`)
  const res = await fetch('https://openrouter.ai/api/v1/audio/transcriptions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}` },
    body: form,
    signal: AbortSignal.timeout(15000),
  })
  if (!res.ok) throw skipFor(res.status, res.headers.get('retry-after'))
  const data = await res.json()
  return { text: String(data.text || '').trim(), seconds: 0, confidence: 0 }
}

const PROVIDERS: Record<SttSource, (i: SttInput) => Promise<{ text: string; seconds: number; confidence: number; words?: unknown[] }>> = {
  local: viaLocal,
  groq: viaGroq,
  deepgram: viaDeepgram,
  openrouter: viaOpenRouter,
}

// --- chain -----------------------------------------------------------------------------------

/** First provider that answers wins. An empty text is an answer (silence), not a failure. */
export async function transcribe(input: SttInput): Promise<SttResult | { error: string }> {
  const st = state()
  const tried: string[] = []
  for (const source of order()) {
    if (!configured(source)) continue
    if (Date.now() < (st.skipUntil[source] || 0)) continue
    const started = Date.now()
    try {
      const r = await PROVIDERS[source](input)
      st.reason[source] = undefined
      st.seconds[source] = (st.seconds[source] || 0) + r.seconds
      st.count[source] = (st.count[source] || 0) + 1
      return { text: r.text, source, ms: Date.now() - started, confidence: r.confidence, words: r.words }
    } catch (err) {
      const skip = err instanceof SkipError ? err : new SkipError(30_000, 'sin respuesta')
      st.skipUntil[source] = Date.now() + skip.skipMs
      st.reason[source] = skip.why
      tried.push(`${source}: ${skip.why}`)
    }
  }
  return {
    error: tried.length
      ? `Sin transcripción (${tried.join(' · ')})`
      : 'Sin transcripción: arranca el Whisper local (npm run stt) o añade GROQ_API_KEY / DEEPGRAM_API_KEY',
  }
}

export interface SttProviderStatus {
  source: SttSource
  configured: boolean
  /** usable right now (configured and not being skipped) */
  ready: boolean
  /** why it is being skipped, in Spanish */
  reason?: string
  /** audio minutes it has transcribed since the server started */
  minutes: number
}

/** Snapshot for the ready check. Local health is probed separately (it can be up but idle). */
export function sttStatus(): { order: SttSource[]; providers: SttProviderStatus[]; since: number } {
  const st = state()
  const now = Date.now()
  return {
    order: order(),
    since: st.since,
    providers: order().map((source) => {
      const skipping = now < (st.skipUntil[source] || 0)
      return {
        source,
        configured: configured(source),
        ready: configured(source) && !skipping,
        reason: skipping ? st.reason[source] : undefined,
        minutes: Math.round(((st.seconds[source] || 0) / 60) * 10) / 10,
      }
    }),
  }
}

/** Clear a provider's skip (e.g. the local service was just started). */
export function sttRevive(source: SttSource): void {
  const st = state()
  st.skipUntil[source] = 0
  st.reason[source] = undefined
}
