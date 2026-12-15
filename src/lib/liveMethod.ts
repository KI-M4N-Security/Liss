// The instant layer of the live coach: everything the method can decide WITHOUT a model.
//
// Runs in the browser on every new sentence (0 ms), so the phase rail, the "síes", the next
// step, method warnings and the first 3D signals move with the conversation. The model only
// adds wording (next question, replies) and the deeper 3D reading on top of this.

import type { MeetingMode, ObjectiveItem } from './modes'
import {
  GATE_MOVES,
  LATE_MOVE,
  detectGates,
  emptyThreeD,
  isRepeatQuestion,
  literalFor,
  type CallPhaseId,
  type DLevel,
  type ThreeD,
  type ThreeDKey,
} from './salesMethod'

export type LiveSpeaker = 'fran' | 'cliente' | 'desconocido'

export interface LiveLine {
  who: LiveSpeaker
  text: string
}

export interface MethodState {
  covered: string[]
  next: ObjectiveItem | null
  phase: CallPhaseId | null
  move: string
  alert: string
  threeD: ThreeD
}

/** "Fran: …" / "Cliente: …" — the exact serialisation the live prompt and the detectors share. */
export function linesToTranscript(lines: LiveLine[]): string {
  // one shared mic (both voices, nobody labelled) → "Voz": the "sí" detectors only trust labelled turns
  return lines.map((l) => `${l.who === 'fran' ? 'Fran' : l.who === 'cliente' ? 'Cliente' : 'Voz'}: ${l.text.trim()}`).join('\n')
}

// A client line that asks something. STT punctuates questions (¿…?); typed lines may only carry an
// accented question word ("qué", not "que": "Que la gente reserve sola" is not a question).
const QUESTION = /\?|^\s*¿|^\s*(y\s+)?(qu[eé] (os|te|me|le|nos)|qué|cuánto|cuántos|cómo|por qué|dónde|cuándo|quién|cuál|se puede|podríais|podéis|tenéis|hacéis)(?![a-zà-ÿñ])/i
// Push-back about the OFFER (a pain like "no tengo tiempo de contestar" is not an objection).
// Pushback on price, trust or commitment: a real objection at any point of the call.
const OBJECTION =
  /(\b(caro|carillo)\b|(es|me parece|sale) (muy |un poco |algo |bastante )?cara\b|se nos va de presupuesto|me lo (tengo que )?pienso|me lo (tengo que )?pensar|tengo que pensarlo|lo tengo que hablar|no me convence|y si no (me |nos )?funciona|no tengo tiempo para (esto|eso)|no conf[ií]o|mala experiencia|me lo hace (gratis|mi))/i
// Early in discovery these usually describe the situation ("ahora no tenemos web"); late, they push back.
const LATE_OBJECTION = /(ya tengo (web|p[aá]gina|instagram|a alguien)|ya (lo )?tenemos|no (lo )?necesito|ahora no|m[aá]s adelante)/i

export function isClientQuestion(text: string): boolean {
  return QUESTION.test(text.trim())
}

/** Objections only count once the offer is on the table (late stage or a proposal call). */
export function isObjection(text: string, lateStage = true): boolean {
  return OBJECTION.test(text) || (lateStage && LATE_OBJECTION.test(text))
}

// Quick evidence for the non-"sí" checkpoints (the deeper model pass confirms them with quotes).
const OBJECTIVE_SIGNALS: Record<string, { who: 'fran' | 'cliente'; re: RegExp }> = {
  dolor: { who: 'cliente', re: /\b(pierdo|perdemos|se (?:me |nos |te )?escapan?|no puedo|no podemos|no (?:llego|llegamos)|no (?:doy|damos) abasto|me cuesta|nos cuesta|no funciona|no la toca nadie|un caos|un l[ií]o)\b/i },
  coste: { who: 'cliente', re: /\b(\d+|diez|quince|veinte|treinta|cien|mil)\b.{0,40}\b(reservas|clientes|mesas|horas|euros|€|pedidos|llamadas|ventas|al mes|a la semana)\b|se va al de al lado/i },
  deseo: { who: 'cliente', re: /\b(quiero|quisiera|me gustar[ií]a|ojal[aá]|so[nñ]ar|que la gente|estar tranquil)/i },
  preview: { who: 'fran', re: /\b(preview|te (lo )?enseño|te muestro|como ves|aqu[ií] tienes|mira (esto|la web))\b/i },
  opinion: { who: 'fran', re: /qu[eé] te parece|c[oó]mo lo ves/i },
  precio: { who: 'fran', re: /\b\d+\s*(€|euros)|precio es|cuesta \d+/i },
  objeciones: { who: 'fran', re: /es el dinero o|hay algo m[aá]s que te fren/i },
}

/** "contexto": the client has already explained a fair bit of their business. */
function contextGiven(lines: LiveLine[]): boolean {
  const words = lines.filter((l) => l.who === 'cliente').reduce((n, l) => n + l.text.split(/\s+/).length, 0)
  return words >= 35
}

/** The 0-ms reading of which checkpoints are done: síes + a passed "sí" closes everything before it + quick signals. */
export function instantCovered(mode: MeetingMode, lines: LiveLine[], prev: string[]): Set<string> {
  const transcript = linesToTranscript(lines)
  const have = new Set([...prev, ...detectGates(transcript)])
  const ids = mode.objectives.map((o) => o.id)
  // a confirmed "sí" is the exit of its step: what comes before it in the method is done
  const lastGate = Math.max(-1, ...mode.objectives.map((o, i) => (o.yes && have.has(o.id) ? i : -1)))
  if (lastGate > 0) ids.slice(0, lastGate).forEach((id) => have.add(id))
  for (const o of mode.objectives) {
    if (have.has(o.id) || o.yes) continue
    if (o.id === 'contexto' && contextGiven(lines)) have.add(o.id)
    const sig = OBJECTIVE_SIGNALS[o.id]
    if (sig && lines.some((l) => l.who === sig.who && sig.re.test(l.text))) have.add(o.id)
  }
  return have
}

function lastFranQuestionRepeats(lines: LiveLine[]): boolean {
  const fran = lines.filter((l) => l.who === 'fran' && l.text.includes('?')).map((l) => l.text)
  if (fran.length < 2) return false
  const last = fran[fran.length - 1]
  return isRepeatQuestion(last, fran.slice(0, -1))
}

/** Fran talking about price / the offer while the pain isn't even confirmed yet. */
function sellingTooEarly(lines: LiveLine[], next: ObjectiveItem | null, mode: MeetingMode): boolean {
  if (!next || mode.id === 'cierre' || !['f1', 'f2'].includes(next.phase || '')) return false
  const lastFran = [...lines].reverse().find((l) => l.who === 'fran')
  return !!lastFran && LATE_MOVE.test(lastFran.text) && !/\?/.test(lastFran.text)
}

function stepMove(next: ObjectiveItem | null, mode: MeetingMode): string {
  if (!next) return mode.id === 'cierre' ? 'Cerrado: confirma los siguientes pasos y agradece.' : 'Todo cubierto: agenda el siguiente paso y cierra.'
  if (next.yes && GATE_MOVES[next.id]) return GATE_MOVES[next.id]
  return `Ahora: ${next.label.toLowerCase()}. ${next.hint}`
}

/** First 3D reading from the client's own sentences + the "síes" (no model involved). */
export function threeDSignals(transcript: string, gates: Set<string>): ThreeD {
  const t = emptyThreeD()
  for (const key of ['dolor', 'dinero', 'deseo'] as ThreeDKey[]) {
    const quote = literalFor(key, transcript)
    if (quote) t[key] = { level: 1, evidence: quote, missing: '' }
  }
  if (gates.has('confirma_dolor') && t.dolor.evidence) t.dolor.level = 3
  if (gates.has('prioridad') && t.deseo.evidence) t.deseo.level = 2
  if (gates.has('presupuesto') && t.dinero.evidence) t.dinero.level = 2
  return t
}

/** Per D, the stronger of two readings (instant signals vs the model's deeper pass). */
export function mergeThreeD(a: ThreeD, b: ThreeD | null | undefined): ThreeD {
  if (!b) return a
  const out = emptyThreeD()
  for (const key of ['dolor', 'dinero', 'deseo'] as ThreeDKey[]) {
    const x = a[key]
    const y = b[key]
    const best = y.level > x.level || (y.level === x.level && y.evidence && !x.evidence) ? y : x
    out[key] = { ...best, missing: best.missing || (best === x ? y.missing : x.missing), level: best.level as DLevel }
  }
  return out
}

export function methodState(
  mode: MeetingMode,
  lines: LiveLine[],
  prevCovered: string[],
  franTalkPct: number | null,
): MethodState {
  const transcript = linesToTranscript(lines)
  const gates = detectGates(transcript)
  const have = instantCovered(mode, lines, prevCovered)
  const covered = mode.objectives.map((o) => o.id).filter((id) => have.has(id))
  const next = mode.objectives.find((o) => !have.has(o.id)) || null
  const phase = (next?.phase ?? mode.phases?.slice(-1)[0] ?? null) as CallPhaseId | null

  let alert = ''
  const target = mode.franTalkTarget ?? 20
  if (lastFranQuestionRepeats(lines)) alert = 'Esa pregunta ya la hiciste: escucha su respuesta o pasa a lo siguiente.'
  else if (sellingTooEarly(lines, next, mode)) alert = 'Aún no vendas: primero su dolor, con sus palabras.'
  else if (franTalkPct !== null && franTalkPct > target + 15) alert = `Estás hablando el ${franTalkPct}%: pregunta corto y deja que hable.`

  return { covered, next, phase, move: stepMove(next, mode), alert, threeD: threeDSignals(transcript, gates) }
}

// ---------------------------------------------------------------------------
// Grounding: a small model sometimes invents a figure ("lo tenemos en 10 días").
// Any number in a suggested reply that isn't in the catalog, the client file or the
// conversation is flagged on the card, so Fran never repeats an invented figure.
// ---------------------------------------------------------------------------
const FIGURE = /(\d+(?:[.,]\d+)?)\s*(%|€|euros?|d[ií]as?|semanas?|mes(?:es)?|horas?|a[ñn]os?|reservas?|clientes?)?/gi

const UNIT_ROOT: [RegExp, string][] = [
  [/^(€|euro)/i, '(?:€|euros?)'],
  [/^%/, '%'],
  [/^d[ií]a/i, 'd[ií]as?'],
  [/^semana/i, 'semanas?'],
  [/^mes/i, 'mes(?:es)?'],
  [/^hora/i, 'horas?'],
  [/^a[ñn]o/i, 'a[ñn]os?'],
  [/^reserva/i, 'reservas?'],
  [/^cliente/i, 'clientes?'],
]

export function ungroundedFigures(reply: string, sources: string): string[] {
  const src = sources.replace(/(\d),(\d)/g, '$1.$2')
  const out: string[] = []
  for (const m of reply.matchAll(FIGURE)) {
    const n = m[1].replace(',', '.').replace('.', '\\.')
    const root = m[2] ? UNIT_ROOT.find(([re]) => re.test(m[2]))?.[1] : undefined
    // with a unit the pair must appear together ("10 días" ≠ "10 reservas"); a bare number just has to appear
    const known = new RegExp(`(^|[^\\d.])${n}(?![\\d])${root ? `\\s*${root}` : ''}`, 'i')
    if (!known.test(src)) out.push(m[0].trim())
  }
  return [...new Set(out)]
}
