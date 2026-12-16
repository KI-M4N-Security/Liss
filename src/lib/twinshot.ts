// TwinShot ↔ Liss: the lead comes in with its dossier, the call goes back with its result.
//
//   TwinShot "Llamar con Liss" → /dashboard/prep?twinshot=<leadId>&api=<base>
//     → GET <api>/api/leads/<id>/dossier → client file (matched on twinshotId) + prep from the dossier
//   call ends → recap → POST <api>/api/leads/<id>/call   (TwinShot dedupes on call_id)
//
// Pure functions only (no stores, no fetch) so they run under `npm test` with Node's own runner.
// The side that touches the stores and the network is lib/twinshotSync.ts.

import type { Client, ClientPrep } from '@/stores/clientStore'

export const TWINSHOT_DEFAULT_API = 'http://127.0.0.1:7777'

/** Base URL: the `api` URL param, then NEXT_PUBLIC_TWINSHOT_API, then the default. Only http(s). */
export function twinshotBase(param?: string | null, envValue: string | undefined = process.env.NEXT_PUBLIC_TWINSHOT_API): string {
  for (const v of [param, envValue]) {
    const s = (v || '').trim()
    if (/^https?:\/\/[^\s]+$/i.test(s)) return s.replace(/\/+$/, '')
  }
  return TWINSHOT_DEFAULT_API
}

// --- dossier ---------------------------------------------------------------------------------

export interface TwinShotOffer {
  slug: string
  name: string
  price: string
}

export interface TwinShotDossier {
  lead: { id: number; name: string; city: string; vertical: string; website: string; phone: string; email: string }
  segment: string
  tier: string
  shot: number | null
  channel: string
  d3: { dolor: number | null; dinero: number | null; deseo: number | null; why: { dolor: string[]; dinero: string[]; deseo: string[] } }
  hook: string
  gaps: string[]
  strengths: string[]
  langs: string[]
  offer: { entry: TwinShotOffer | null; real: TwinShotOffer | null }
  preview: { key: string; url: string; live: boolean } | null
  history: { at: string; kind: string; detail: string }[]
  twinshotUrl: string
}

/** What a client file keeps from TwinShot (refreshed on every import, never typed by Fran). */
export interface TwinShotLink extends Omit<TwinShotDossier, 'lead' | 'history'> {
  id: number
  api: string
  phone: string
  email: string
  importedAt: string
  /** last call result sent back */
  lastReport?: TwinShotReportStatus
}

export interface TwinShotReportStatus {
  callId: string
  ok: boolean
  at: string
  outcome?: TwinShotOutcome
  error?: string
}

function s(v: unknown, max = 600): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : typeof v === 'number' ? String(v) : ''
}

function n(v: unknown): number | null {
  const x = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN
  return Number.isFinite(x) ? x : null
}

function list(v: unknown, max = 8, len = 300): string[] {
  return Array.isArray(v) ? v.map((x) => s(x, len)).filter(Boolean).slice(0, max) : []
}

function obj(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
}

function offer(v: unknown): TwinShotOffer | null {
  const o = obj(v)
  const out = { slug: s(o.slug, 80), name: s(o.name, 160), price: s(o.price, 120) }
  return out.slug || out.name ? out : null
}

/** Validate TwinShot's JSON. Returns null when it isn't a lead dossier. */
export function parseDossier(raw: unknown): TwinShotDossier | null {
  const r = obj(raw)
  const lead = obj(r.lead)
  const id = n(lead.id)
  if (id === null || !s(lead.name)) return null
  const d3 = obj(r.d3)
  const why = obj(d3.why)
  const p = obj(r.preview)
  const o = obj(r.offer)
  return {
    lead: {
      id,
      name: s(lead.name, 160),
      city: s(lead.city, 120),
      vertical: s(lead.vertical, 40),
      website: s(lead.website, 300),
      phone: s(lead.phone, 60),
      email: s(lead.email, 160),
    },
    segment: s(r.segment, 20),
    tier: s(r.tier, 4),
    shot: n(r.shot),
    channel: s(r.channel, 20),
    d3: {
      dolor: n(d3.dolor),
      dinero: n(d3.dinero),
      deseo: n(d3.deseo),
      why: { dolor: list(why.dolor), dinero: list(why.dinero), deseo: list(why.deseo) },
    },
    hook: s(r.hook, 400),
    gaps: list(r.gaps, 10),
    strengths: list(r.strengths, 10),
    langs: list(r.langs, 6, 10),
    offer: { entry: offer(o.entry), real: offer(o.real) },
    preview: s(p.url) ? { key: s(p.key, 80), url: s(p.url, 300), live: p.live === true } : null,
    history: Array.isArray(r.history)
      ? r.history.slice(-20).map((h) => ({ at: s(obj(h).at, 40), kind: s(obj(h).kind, 40), detail: s(obj(h).detail, 300) }))
      : [],
    twinshotUrl: s(r.twinshot_url, 300),
  }
}

const VERTICAL: Record<string, string> = {
  restaurant: 'Restaurante',
  realestate: 'Inmobiliaria',
  pharmacy: 'Farmacia',
}

/**
 * Client fields from a dossier. On an existing file only the empty fields are filled — Fran's own
 * notes and corrections are never overwritten; the TwinShot block itself is always refreshed.
 */
export function dossierToClient(d: TwinShotDossier, api: string, existing?: Partial<Client> | null, now = new Date()): Partial<Client> {
  const keep = (field: keyof Client, value: string): Record<string, string> => {
    const cur = existing ? existing[field] : undefined
    return typeof cur === 'string' && cur.trim() ? {} : value ? { [field]: value } : {}
  }
  const { lead } = d
  const link: TwinShotLink = {
    segment: d.segment,
    tier: d.tier,
    shot: d.shot,
    channel: d.channel,
    d3: d.d3,
    hook: d.hook,
    gaps: d.gaps,
    strengths: d.strengths,
    langs: d.langs,
    offer: d.offer,
    preview: d.preview,
    twinshotUrl: d.twinshotUrl,
    id: lead.id,
    api,
    phone: lead.phone,
    email: lead.email,
    importedAt: now.toISOString(),
    ...(existing?.twinshot?.lastReport ? { lastReport: existing.twinshot.lastReport } : {}),
  }
  const source = ['TwinShot', d.tier && `tier ${d.tier}`, d.shot !== null && `shot ${d.shot}`, d.channel && `canal ${d.channel}`].filter(Boolean).join(' · ')
  return {
    ...keep('name', lead.name),
    ...keep('sector', VERTICAL[lead.vertical] || lead.vertical),
    ...keep('location', lead.city),
    ...keep('web', lead.website),
    ...keep('source', source),
    ...(existing ? {} : { stage: 'nuevo' as const }),
    twinshotId: lead.id,
    twinshot: link,
  }
}

// --- offers ----------------------------------------------------------------------------------

/** TwinShot offer slug → Liss catalog id (until TwinShot sends the catalog ids itself). */
export const TWINSHOT_OFFER_ID: Record<string, string> = {
  web_restaurante: 'web-local',
  pedidos_reservas_wa: 'suite-sala',
}

/** The restaurant offers: Suite first, Web as the fallback. */
const SUITE = 'suite-sala'
const WEB = 'web-local'

export interface CatalogOffer {
  id: string
  name: string
  price: string
  active?: boolean
}

export interface OfferStep {
  label: string
  /** catalog id ('' when TwinShot's offer has no match in the catalog) */
  id: string
  name: string
  price: string
}

export interface OfferPlan {
  steps: OfferStep[]
  note: string
}

export function catalogIdFor(slug: string): string {
  return TWINSHOT_OFFER_ID[slug] || slug
}

/**
 * What to pitch, from TwinShot's offer ladder and Liss's catalog (names and prices always from the
 * catalog when the offer maps to it). Restaurants: the Suite leads, the Web is the fallback, and a
 * restaurant whose site is already strong never gets the Web. Anything else keeps entry → real.
 */
export function offerPlan(offer: TwinShotDossier['offer'], segment: string, catalog: CatalogOffer[]): OfferPlan {
  const active = catalog.filter((c) => c.active !== false)
  const find = (id: string) => active.find((c) => c.id === id)
  const step = (label: string, o: TwinShotOffer | CatalogOffer): OfferStep => {
    const c = find('slug' in o ? catalogIdFor(o.slug) : o.id)
    return c ? { label, id: c.id, name: c.name, price: c.price } : { label, id: '', name: o.name, price: o.price }
  }
  const offers = [offer.entry, offer.real].filter((o): o is TwinShotOffer => !!o)
  const suite = find(SUITE)
  const web = find(WEB)
  if (suite && offers.some((o) => [SUITE, WEB].includes(catalogIdFor(o.slug)))) {
    const strongSite = segment === 'strong'
    return {
      steps: [step('Propón', suite), ...(web && !strongSite ? [step('Si es demasiado', web)] : [])],
      note: strongSite ? 'Su web ya es buena: no le vendas web, véndele el control de su sala.' : '',
    }
  }
  return { steps: offers.map((o, i) => step(i === 0 ? 'Entrada' : 'Después', o)), note: '' }
}

function planLine(plan: OfferPlan): string {
  const steps = plan.steps.map((x) => `${x.label}: ${x.name}${x.price ? ` (${x.price})` : ''}`).join(' → ')
  return [steps, plan.note].filter(Boolean).join('. ')
}

function score(v: number | null): string {
  return v === null ? '' : `${v}/10 · `
}

/**
 * A prep sheet straight from the dossier: the hook opens, the 3D hypothesis comes from TwinShot's
 * evidence, the offer plan comes from the catalog (Suite first for restaurants), the preview is the proof. "Preparar" in Liss then
 * writes the questions on top of it (the dossier is in the client prompt).
 */
export function dossierToPrep(d: TwinShotDossier, catalog: CatalogOffer[], now = new Date()): ClientPrep {
  const plan = offerPlan(d.offer, d.segment, catalog)
  return {
    fitSolutionId: plan.steps.find((x) => x.id)?.id || '',
    fitWhy: planLine(plan),
    hypothesis: {
      dolor: `${score(d.d3.dolor)}${d.d3.why.dolor.join('; ') || 'sin evidencia en TwinShot'}`,
      dinero: `${score(d.d3.dinero)}${d.d3.why.dinero.join('; ') || 'sin evidencia en TwinShot'}`,
      deseo: `${score(d.d3.deseo)}${d.d3.why.deseo.join('; ') || 'sin evidencia en TwinShot'}`,
    },
    opener: d.hook,
    questions: [],
    reinforce: d.strengths.slice(0, 4),
    avoid: [],
    valueProof: d.preview ? `Enséñale su preview${d.preview.live ? '' : ' (aún no publicado)'}: ${d.preview.url}` : '',
    generatedAt: now.toISOString(),
    source: 'twinshot',
  }
}

/** The dossier, compact, for the client prompt (prep, live copilot, proposal). */
/** TwinShot's web segment (none|weak|polish|strong|unknown) in plain Spanish; '' when unknown. */
export const SEGMENT_LABEL: Record<string, string> = {
  none: 'sin web',
  weak: 'web flojita',
  polish: 'web mejorable',
  strong: 'web buena',
}

export function twinshotPromptLines(t: TwinShotLink | undefined, catalog: CatalogOffer[] = []): string[] {
  if (!t) return []
  const ladder = planLine(offerPlan(t.offer, t.segment, catalog))
  return [
    `- Investigación previa (TwinShot, lead #${t.id}, tier ${t.tier || '?'}): estimaciones de antes de hablar, NO palabras del cliente.`,
    t.hook ? `- Gancho verificado para abrir: ${t.hook}` : '',
    t.gaps.length ? `- Huecos detectados en su web/presencia: ${t.gaps.slice(0, 5).join('; ')}` : '',
    t.strengths.length ? `- Lo que ya hace bien: ${t.strengths.slice(0, 4).join('; ')}` : '',
    `- 3D estimadas: dolor ${t.d3.dolor ?? '?'}/10, dinero ${t.d3.dinero ?? '?'}/10, deseo ${t.d3.deseo ?? '?'}/10`,
    ladder ? `- Qué proponer: ${ladder}` : '',
    t.preview ? `- Preview ya hecho para él: ${t.preview.url}` : '',
    t.langs.length ? `- Idiomas de su web: ${t.langs.join(', ')}` : '',
  ].filter(Boolean)
}

// --- after the call --------------------------------------------------------------------------

export type TwinShotOutcome = 'meeting' | 'interested' | 'callback' | 'no_answer' | 'not_now' | 'no'

export const OUTCOME_LABEL: Record<TwinShotOutcome, string> = {
  meeting: 'Reunión agendada',
  interested: 'Interesado',
  callback: 'Volver a llamar',
  no_answer: 'No contestó',
  not_now: 'Ahora no',
  no: 'No le interesa',
}

export interface TwinShotCallReport {
  outcome: TwinShotOutcome
  summary: string
  next_step: string
  next_date: string | null
  objections: string[]
  decider: string
  promised: string
  threed: { dolor: string; dinero: string; deseo: string } | null
  call_id: string
  source: 'liss'
}

interface Line {
  who: 'fran' | 'cliente'
  text: string
}

function lines(conversation: string): Line[] {
  return conversation
    .split('\n')
    .map((l) => l.trim())
    .map((l) => {
      const m = /^(fran|cliente)\s*:\s*(.+)$/i.exec(l)
      return m ? { who: m[1].toLowerCase() as Line['who'], text: m[2] } : null
    })
    .filter((l): l is Line => !!l)
}

const WEEKDAYS = ['domingo', 'lunes', 'martes', 'mi[eé]rcoles', 'jueves', 'viernes', 's[aá]bado']
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

const DATE_WORD = new RegExp(
  `\\b(hoy|pasado mañana|(?<!la |por la |esta |de )mañana|${WEEKDAYS.join('|')}|\\d{1,2} de (?:${MONTHS.join('|')})|\\d{1,2}/\\d{1,2}(?:/\\d{2,4})?|el \\d{1,2}\\b(?! de |\\/))`,
  'gi',
)

function iso(d: Date): string {
  const p = (x: number) => String(x).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

function addDays(base: Date, days: number): Date {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate())
  d.setDate(d.getDate() + days)
  return d
}

function dateFromToken(tok: string, base: Date): string | null {
  const t = tok.toLowerCase()
  if (t === 'hoy') return iso(base)
  if (t === 'pasado mañana') return iso(addDays(base, 2))
  if (t === 'mañana') return iso(addDays(base, 1))
  const wd = WEEKDAYS.findIndex((w) => new RegExp(`^${w}$`).test(t))
  if (wd >= 0) {
    // "el viernes" said on a Friday means next week's
    const diff = (wd - base.getDay() + 7) % 7 || 7
    return iso(addDays(base, diff))
  }
  const year = base.getFullYear()
  const future = (d: Date) => (d < addDays(base, 0) ? new Date(d.getFullYear() + 1, d.getMonth(), d.getDate()) : d)
  let m = /^(\d{1,2}) de (\w+)$/.exec(t)
  if (m) {
    const mi = MONTHS.indexOf(m[2])
    const day = Number(m[1])
    if (mi >= 0 && day >= 1 && day <= 31) return iso(future(new Date(year, mi, day)))
  }
  m = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/.exec(t)
  if (m) {
    const day = Number(m[1])
    const mi = Number(m[2]) - 1
    if (day >= 1 && day <= 31 && mi >= 0 && mi <= 11) {
      if (m[3]) return iso(new Date(m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]), mi, day))
      return iso(future(new Date(year, mi, day)))
    }
  }
  m = /^el (\d{1,2})$/.exec(t)
  if (m) {
    const day = Number(m[1])
    if (day >= 1 && day <= 31) {
      const thisMonth = new Date(year, base.getMonth(), day)
      return iso(thisMonth < addDays(base, 0) ? new Date(year, base.getMonth() + 1, day) : thisMonth)
    }
  }
  return null
}

/** The last concrete date mentioned in a text ("el viernes", "mañana", "20 de enero", "20/1"…). */
export function parseNextDate(text: string, base: Date): string | null {
  const toks = [...(text || '').matchAll(DATE_WORD)].map((m) => m[1])
  for (let i = toks.length - 1; i >= 0; i--) {
    const d = dateFromToken(toks[i], base)
    if (d) return d
  }
  return null
}

const MEETING_ASK = /(reuni[oó]n|cita|llamada|te llamo|os llamo|nos vemos|lo vemos|lo veamos|vernos|quedamos|agendamos|te viene bien|os viene bien|te va bien|os va bien|paso por|me paso)/i
const YES = /^(s[ií]\b|vale\b|perfecto|genial|de acuerdo|ok\b|claro|venga|hecho|me (?:va|viene) bien|nos (?:va|viene) bien|por supuesto)|(me|nos) (va|viene) bien/i
const NO_INTEREST = /(no (me|nos) interesa|no estamos interesad|no gracias|no queremos|no necesitamos nada|d[eé]jalo|no me llames)/i
const NOT_NOW = /(ahora no|m[aá]s adelante|no es (el )?(buen )?momento|despu[eé]s del verano|el a[nñ]o que viene|en unos meses)/i

/**
 * A meeting only counts when Fran proposed one with a date and the client said yes to it in the
 * very next line — never from the model's summary.
 */
export function agreedMeeting(conversation: string, base: Date): { agreed: boolean; date: string | null } {
  const ls = lines(conversation)
  for (let i = ls.length - 2; i >= 0; i--) {
    const ask = ls[i]
    const reply = ls[i + 1]
    if (ask.who !== 'fran' || reply.who !== 'cliente') continue
    if (!MEETING_ASK.test(ask.text) || !YES.test(reply.text.trim())) continue
    const date = parseNextDate(reply.text, base) || parseNextDate(ask.text, base)
    if (date) return { agreed: true, date }
  }
  return { agreed: false, date: null }
}

/** Outcome for TwinShot from the recap + the conversation. Unsure → "callback"; "meeting" only when agreed. */
export function mapOutcome(recap: { type?: string; data?: Record<string, unknown> } | null, conversation: string, base: Date): TwinShotOutcome {
  const ls = lines(conversation)
  const client = ls.filter((l) => l.who === 'cliente').map((l) => l.text).join('\n')
  // nobody answered: nothing said, or only Fran's lines (voicemail, ringing)
  if (!conversation.trim() || (ls.length > 0 && !client.trim())) return 'no_answer'
  if (agreedMeeting(conversation, base).agreed) return 'meeting'
  const d = recap?.data || {}
  const verdict = s(d.verdict).toUpperCase()
  const outcome = s(d.outcome).toLowerCase()
  if (verdict === 'DESCARTAR' || NO_INTEREST.test(client)) return verdict === 'PROPUESTA' ? 'interested' : 'no'
  if (verdict === 'PROPUESTA' || outcome === 'cerrado' || outcome === 'casi') return 'interested'
  if (NOT_NOW.test(client) || outcome === 'frio') return 'not_now'
  return 'callback'
}

function threeDText(v: unknown): string {
  const o = obj(v)
  const level = n(o.level)
  const ev = s(o.evidence, 300)
  if (level === null && !ev) return ''
  return `${level ?? 0}/3${ev ? ` · «${ev}»` : ''}`
}

/** The POST body for <api>/api/leads/<id>/call. */
export function buildCallReport(opts: {
  recap: { type?: string; data?: Record<string, unknown> } | null
  conversation: string
  callId: string
  base: Date
  /** set by Fran's quick buttons when there was no conversation to recap */
  outcome?: TwinShotOutcome
}): TwinShotCallReport {
  const d = opts.recap?.data || {}
  const meeting = agreedMeeting(opts.conversation, opts.base)
  const outcome = opts.outcome || mapOutcome(opts.recap, opts.conversation, opts.base)
  const t = obj(d.threeD)
  const threed = opts.recap?.type === 'threed' && Object.keys(t).length
    ? { dolor: threeDText(t.dolor), dinero: threeDText(t.dinero), deseo: threeDText(t.deseo) }
    : null
  const nextStep = s(d.nextStep, 300)
  const summary = s(d.summary, 600) || [s(d.situationA) && `Hoy: ${s(d.situationA, 280)}`, s(d.situationB) && `Quiere: ${s(d.situationB, 280)}`].filter(Boolean).join(' · ')
  return {
    outcome,
    summary: summary || (opts.outcome ? OUTCOME_LABEL[opts.outcome] : ''),
    next_step: nextStep,
    next_date: meeting.date || (outcome === 'callback' || outcome === 'interested' ? parseNextDate(nextStep, opts.base) : null),
    objections: [...list(d.objections, 6), ...list(d.openObjections, 6)].slice(0, 6),
    decider: s(d.decisores, 200),
    promised: list(d.promised, 6).join('; '),
    threed,
    call_id: opts.callId,
    source: 'liss',
  }
}
