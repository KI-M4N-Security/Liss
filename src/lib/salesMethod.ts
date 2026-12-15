// Fran's sales method, encoded as data.
// Source: "Estructura 4 fases llamada de venta para fluir, liderar y cerrar oportunidades"
// + the 3D rule (Dolor, Dinero, Deseo). Prompts and live UI both read from here, so the
// method only lives in one place.

export type CallPhaseId = 'f1' | 'f2' | 'f3' | 'f4'

export interface CallPhase {
  id: CallPhaseId
  /** short label for the phase rail */
  label: string
  title: string
  /** what Fran is trying to get out of this phase */
  goal: string
  /** target share of talk time for Fran in this phase (0..100) */
  franTalkTarget: number
  /** "gate" that must happen before moving on — the magic words */
  gate?: string
  /** reference questions from the method (Liss adapts them to the client) */
  questions: string[]
}

export const CALL_PHASES: CallPhase[] = [
  {
    id: 'f1',
    label: 'Conexión',
    title: 'Romper el hielo y crear el marco',
    goal:
      'Conexión personal informal (observar qué dice y desde dónde) y crear el marco: duración, ' +
      'primero preguntas sobre su situación, al final si tiene sentido cómo trabajamos. Primer "sí" pequeño.',
    franTalkTarget: 10,
    gate: 'Acepta el marco ("¿te parece bien?" → sí)',
    questions: [
      'Oye, si quieres empezamos. Esta llamada durará unos 45 minutos; primero necesito entender bien tu situación, y al final, si tiene sentido, te cuento cómo trabajo. ¿Te parece bien?',
    ],
  },
  {
    id: 'f2',
    label: 'Dolor',
    title: 'Contexto + descubrir el dolor real',
    goal:
      'Contexto (a qué se dedican, cómo captan clientes, ticket medio, volumen), problema y desencadenante ' +
      '("¿por qué ahora?"), soluciones probadas, y CUANTIFICAR el dolor (tiempo, dinero, energía) y la urgencia.',
    franTalkTarget: 10,
    gate: 'Recap del dolor → el cliente dice "sí, es correcto" y reconoce que hay un problema',
    questions: [
      '¿Me haces un overview de a qué os dedicáis?',
      '¿Cómo conseguís clientes hoy y qué os cuesta más?',
      '¿Cuál es el ticket medio? ¿Cuántos clientes tenéis?',
      '¿Cuál es el problema principal que os gustaría resolver?',
      '¿Qué ha hecho que quieras buscar ayuda ahora?',
      '¿Habéis probado alguna solución antes?',
      '¿Qué os cuesta no resolverlo, en tiempo, dinero o energía?',
      '¿Qué pasa si esto sigue igual dentro de seis meses?',
    ],
  },
  {
    id: 'f3',
    label: 'Deseo',
    title: 'Pintar el mañana',
    goal:
      'Que describa su situación ideal y qué le mueve de verdad. Recap del deseo y pedir la prioridad del 1 al 10.',
    franTalkTarget: 10,
    gate: 'Deseo validado + prioridad del 1 al 10 (alta = seguir)',
    questions: [
      '¿Cómo sería tu situación ideal?',
      '¿Qué cambiaría en tu día a día si esto se resolviera?',
      '¿Qué es lo que realmente te mueve con esto?',
      'Del 1 al 10, ¿qué prioridad tiene para ti resolverlo?',
    ],
  },
  {
    id: 'f4',
    label: 'Solución',
    title: 'Presentar la solución',
    goal:
      'Recap A (hoy) → B (deseo) y pedir permiso. Presentar SU solución a medida con SU lenguaje, sin preguntas, ' +
      'beneficios antes que características, puente entre dolor y deseo, por qué somos diferentes. ' +
      'Precio: mejor que lo pregunte él; dilo y quédate en silencio.',
    franTalkTarget: 90,
    gate: 'Sí a la propuesta o siguiente reunión agendada con todos los decisores',
    questions: [
      'Entonces hoy estás en (A) y quieres llegar a (B) lo antes posible. Justo eso es lo que hago. ¿Te cuento cómo te puedo ayudar?',
      '¿Qué te parece lo que te he contado?',
      '¿Cuánto presupuesto tenéis pensado para esto?',
      '¿El problema es el dinero o hay algo más que te frena?',
    ],
  },
]

export function getPhase(id: string | null | undefined): CallPhase | undefined {
  return CALL_PHASES.find((p) => p.id === id)
}

// ---------------------------------------------------------------------------
// The 3D rule — qualification verdict
// ---------------------------------------------------------------------------
export type ThreeDKey = 'dolor' | 'dinero' | 'deseo'

/** 0 = nada, 1 = indicio, 2 = claro, 3 = confirmado por el cliente (con sus palabras / cifra) */
export type DLevel = 0 | 1 | 2 | 3

export interface DState {
  level: DLevel
  /** literal quote from the client that proves it */
  evidence: string
  /** what is still missing to confirm it */
  missing: string
}

export type ThreeD = Record<ThreeDKey, DState>

export const THREE_D: { key: ThreeDKey; label: string; hint: string }[] = [
  {
    key: 'dolor',
    label: 'Dolor',
    hint: 'Problema concreto que le duele, con causa y coste (tiempo, clientes, dinero, imagen). Él lo reconoce.',
  },
  {
    key: 'dinero',
    label: 'Dinero',
    hint: 'Capacidad y disposición de invertir: ticket/facturación, lo que ya gasta, presupuesto o rango aceptado.',
  },
  {
    key: 'deseo',
    label: 'Deseo',
    hint: 'Resultado que quiere de verdad y prioridad alta (≥7/10) para conseguirlo pronto.',
  },
]

export const LEVEL_LABELS: Record<DLevel, string> = {
  0: 'Sin datos',
  1: 'Indicio',
  2: 'Claro',
  3: 'Confirmado',
}

export function emptyThreeD(): ThreeD {
  return {
    dolor: { level: 0, evidence: '', missing: '' },
    dinero: { level: 0, evidence: '', missing: '' },
    deseo: { level: 0, evidence: '', missing: '' },
  }
}

/** All three D at least "claro" → move from qualification to the proposal call. */
export function threeDReady(t: ThreeD | null | undefined): boolean {
  if (!t) return false
  return t.dolor.level >= 2 && t.dinero.level >= 2 && t.deseo.level >= 2
}

export function normalizeThreeD(raw: unknown): ThreeD {
  const base = emptyThreeD()
  if (!raw || typeof raw !== 'object') return base
  const r = raw as Record<string, unknown>
  for (const { key } of THREE_D) {
    const v = r[key]
    if (v && typeof v === 'object') {
      const o = v as Record<string, unknown>
      const lvl = Math.max(0, Math.min(3, Math.round(Number(o.level) || 0))) as DLevel
      base[key] = {
        level: lvl,
        evidence: typeof o.evidence === 'string' ? o.evidence : '',
        missing: typeof o.missing === 'string' ? o.missing : '',
      }
    }
  }
  return base
}

// ---------------------------------------------------------------------------
// Method rules injected into prompts
// ---------------------------------------------------------------------------
export const METHOD_RULES = [
  'Proyecta seguridad, calma y certeza. Fran dirige la llamada; no es un junior.',
  'En fases 1-3 Fran habla ~10% y solo para preguntar. En la fase 4 habla ~90% para demostrar autoridad.',
  'Preguntas cortas, precisas, una cada vez. Nada de preguntas dobles ni respuestas largas.',
  'Antes de pasar de fase: recapitular y conseguir un "sí, es correcto" (la cadena de síes pequeños).',
  'En la fase 4 no se hacen preguntas nuevas: se presenta su solución a medida, con SUS palabras.',
  'Vender la solución que quiere (lo que le lleva de A a B), no el servicio. Beneficios antes que características.',
  'Precio: mejor que lo pregunte el cliente. Dilo y quédate en silencio. No justifiques de inmediato.',
  'Objeción: "¿El problema es el dinero o hay algo más que te frena?" Si es dinero, opciones de pago; si no, reconectar con el dolor y su prioridad.',
  'Si acepta, cerrar rápido: siguientes pasos claros (factura, contrato, pago, inicio).',
  'Nunca terminar sin agendar la siguiente reunión con todos los decisores.',
  'Si huelen necesidad, se van: no forzar, no presionar, ayudar.',
]

export function methodRulesText(): string {
  return METHOD_RULES.map((r) => `- ${r}`).join('\n')
}

export function phasesText(phaseIds?: CallPhaseId[]): string {
  return CALL_PHASES.filter((p) => !phaseIds || phaseIds.includes(p.id))
    .map((p) => `- ${p.id.toUpperCase()} ${p.title} (Fran habla ~${p.franTalkTarget}%): ${p.goal}${p.gate ? ` Puerta: ${p.gate}.` : ''}`)
    .join('\n')
}

// ---------------------------------------------------------------------------
// Live-coach guardrails (keep a small local model on the method)
// ---------------------------------------------------------------------------

/** What to do to win each "sí" gate, in Fran's own words from the method. */
export const GATE_MOVES: Record<string, string> = {
  marco: 'Pon el marco: primero preguntas, al final cómo trabajas. «¿Te parece bien?»',
  confirma_dolor: 'Recapitula su dolor con sus palabras y pide el «sí, es correcto».',
  prioridad: 'Recapitula lo que quiere conseguir y pide una prioridad del 1 al 10.',
  siguiente: 'Agenda la reunión de propuesta: fecha concreta y con todos los que deciden.',
  recap_gap: 'Recapitula de dónde está a dónde quiere ir, con sus palabras, y pide permiso para enseñarle la solución.',
  cierre: 'Di el precio y calla. Si duda: «¿Es el dinero o hay algo más que te frena?»',
}

/** Questions Fran has already asked (lines "Fran: …?"), newest last. */
export function askedQuestions(transcript: string, max = 10): string[] {
  const out: string[] = []
  for (const line of transcript.split('\n')) {
    const m = line.match(/^\s*Fran:\s*(.+)$/i)
    if (!m) continue
    for (const q of m[1].match(/[¿]?[^.?!¿]*\?/g) || []) {
      const t = q.trim()
      if (t.length > 6) out.push(t)
    }
  }
  return out.slice(-max)
}

function words(s: string): Set<string> {
  return new Set(
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9ñ ]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2),
  )
}

/** True when a suggested question is basically one Fran already asked. */
export function isRepeatQuestion(q: string, asked: string[]): boolean {
  const a = words(q)
  if (!a.size) return false
  return asked.some((prev) => {
    const b = words(prev)
    let common = 0
    a.forEach((w) => { if (b.has(w)) common++ })
    return common / Math.min(a.size, b.size || 1) >= 0.6
  })
}

/** A quote counts only if it really is in the conversation (most of its words appear there). */
export function quoteInTranscript(quote: unknown, transcript: string): boolean {
  if (typeof quote !== 'string') return false
  const q = words(quote)
  if (q.size < 2) return false
  const t = words(transcript)
  let hit = 0
  q.forEach((w) => { if (t.has(w)) hit++ })
  return hit / q.size >= 0.7
}

/** Small models sometimes echo the instruction instead of answering: drop those. */
export function isEchoedInstruction(text: string): boolean {
  return /o ''|aviso urgente si|máx \d+ palabras|en imperativo|cita breve/i.test(text)
}

/** What the client said (lines "Cliente: …"); the whole text when there are no speaker labels. */
export function clientText(transcript: string): string {
  const lines = transcript.split('\n').filter((l) => /^\s*Cliente\s*:/i.test(l))
  return lines.length ? lines.map((l) => l.replace(/^\s*Cliente\s*:\s*/i, '')).join('\n') : transcript
}

const MONEY = /(\d+[.,]?\d*\s*(€|euros?|eur)|euros|presupuesto|al mes|invertir|pagar(?:lo|íamos)?|pagamos|ticket|factur)/i

const D_SIGNALS: Record<ThreeDKey, RegExp> = {
  dinero: MONEY,
  deseo: /\b(quiero|quisiera|me gustar[ií]a|ojal[aá]|tranquil|so[nñ]ar|prioridad)\b|^\W*(un |una )?(siete|ocho|nueve|diez|[7-9]|10)\b/i,
  dolor: /\b(pierdo|perdemos|se (?:me |nos |te )?escapan?|no puedo|no podemos|no (?:llego|llegamos)|no (?:doy|damos) abasto|(?<!sin )problema|me cuesta|nos cuesta|no la toca nadie|no funciona)\b/i,
}

/** The client's own sentence that carries this D, newest first. */
export function literalFor(key: ThreeDKey, transcript: string): string {
  const sentences = clientText(transcript).split(/(?<=[.!?…;])\s+|\n/).reverse()
  return (sentences.find((s) => D_SIGNALS[key].test(s)) || '').trim().slice(0, 160)
}

function moneyQuote(transcript: string): string {
  return literalFor('dinero', transcript)
}

/**
 * A D is only "claro"/"confirmado" with evidence the CLIENT really said. Dinero prefers the
 * client's own money sentence when the model quoted something unrelated.
 */
export function groundThreeD(t: ThreeD, transcript: string): ThreeD {
  const said = clientText(transcript)
  const out = { ...t }
  const money = moneyQuote(transcript)
  if (money && !MONEY.test(out.dinero.evidence)) {
    out.dinero = { ...out.dinero, evidence: money, level: Math.max(out.dinero.level, 1) as DLevel }
  }
  for (const k of Object.keys(out) as ThreeDKey[]) {
    const d = out[k]
    if (d.level >= 2 && !quoteInTranscript(d.evidence, said)) {
      // the model paraphrased: keep the level only if the client really said something that carries this D
      const literal = literalFor(k, transcript)
      out[k] = literal
        ? { ...d, evidence: literal }
        : { ...d, level: 1, missing: d.missing || 'Confirmarlo con sus palabras' }
    }
  }
  return out
}

/** Fran's F1 frame, word for word from the method. Appended to the prep opener. */
export const FRAME_LINE =
  'Si te parece, hacemos así: son unos 45 minutos; primero te hago unas preguntas para entender bien cómo os va y, al final, si tiene sentido, te cuento cómo trabajo. ¿Te parece bien?'

/** Moves that belong to the end of the call (booking, price, closing). */
export const LATE_MOVE = /agend|propuesta|precio|cierra|cerrar|firma|presupuesto|factura|contrato/i

// ---------------------------------------------------------------------------
// The "síes" are detected from the conversation itself, not left to the model:
// Fran sets the frame / recaps / asks priority / proposes a date, and the client says yes.
// ---------------------------------------------------------------------------
interface Turn { who: 'fran' | 'cliente'; text: string }

function turns(transcript: string): Turn[] {
  const out: Turn[] = []
  for (const line of transcript.split('\n')) {
    const m = line.match(/^\s*(Fran|Cliente)\s*:\s*(.+)$/i)
    if (m) out.push({ who: m[1].toLowerCase() === 'fran' ? 'fran' : 'cliente', text: m[2] })
  }
  return out
}

// JS \b ignores accented letters ("Sí," would never match), so end words with an explicit lookahead.
const END = '(?![a-zà-ÿñ])'
const YES = new RegExp(`^[^a-zà-ÿñ]*(s[ií]|claro|exacto|correcto|eso es|tal cual|perfecto|vale|de acuerdo|totalmente|as[ií] es|venga|adelante|me parece bien|por supuesto)${END}`, 'i')
const PRIORITY_NUM = /\b(10|[1-9]|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\b/i
const DATE = /\b(lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo|ma[nñ]ana|pasado ma[nñ]ana|semana que viene|pr[oó]xima semana|el d[ií]a \d+|a las \d+)/i

/** Fran's line followed by the client's answer. */
function exchanges(t: Turn[]): { fran: string; reply: string }[] {
  const out: { fran: string; reply: string }[] = []
  for (let i = 0; i < t.length - 1; i++) {
    if (t[i].who === 'fran' && t[i + 1].who === 'cliente') out.push({ fran: t[i].text, reply: t[i + 1].text })
  }
  return out
}

export function detectGates(transcript: string): Set<string> {
  const ex = exchanges(turns(transcript))
  const all = transcript
  const got = new Set<string>()
  for (const { fran, reply } of ex) {
    const yes = YES.test(reply)
    if (yes && /te parece( bien)?|durar[aá]|minutos|primero te (hago|pregunto)/i.test(fran)) got.add('marco')
    if (yes && /(entonces|si te (he )?entend|resumiendo|o sea|me dices que|lo que me cuentas|a ver si lo tengo)|(¿(es as[ií]|correcto|verdad|me equivoco)\?)/i.test(fran)) {
      got.add('confirma_dolor')
      got.add('recap_gap')
    }
    if (/prioridad|del 1 al 10|del uno al diez|de 1 a 10/i.test(fran) && PRIORITY_NUM.test(reply)) got.add('prioridad')
    if (/(reuni[oó]n|vernos|propuesta|quedamos|agenda)/i.test(fran) && (DATE.test(reply) || (yes && DATE.test(fran)))) got.add('siguiente')
    if (/precio|euros|€|al mes|cuota/i.test(fran) && new RegExp(`^[^a-zà-ÿñ]*(s[ií]|adelante|vamos|hag[aá]moslo|me lo quedo|trato|cerrado|perfecto)${END}`, 'i').test(reply)) got.add('cierre')
  }
  if (/presupuesto|invertir|rango de precio|cu[aá]nto.{0,30}(dedicar|gastar|pagar)/i.test(all)) got.add('presupuesto')
  if (/\b(soci[oa]s?|mi (marido|mujer|pareja|hermano|hermana|padre|madre)|decid(o|imos|e)|la decisi[oó]n|consultarlo)\b/i.test(all)) got.add('decisor')
  return got
}

/** Checkpoints whose evidence must come from detectGates, never from the model. */
export const DETERMINISTIC_GATES = new Set(['marco', 'confirma_dolor', 'prioridad', 'siguiente', 'presupuesto', 'decisor', 'recap_gap', 'cierre'])

/** Same phrase regardless of case, accents and punctuation ("Un nueve." == "un nueve"). */
export function phraseKey(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9ñ ]/g, ' ').replace(/\s+/g, ' ').trim()
}

/**
 * The client's own expressions only: drops Fran's lines, questions, bare yes/no and fragments,
 * keeps phrases that really appear in what the client said.
 */
export function clientPhrases(list: string[], transcript: string, max = 10): string[] {
  const said = phraseKey(clientText(transcript))
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of list) {
    const t = raw.trim().replace(/^["'«“]+|["'»”]+$/g, '').replace(/[.,;:]+$/, '')
    const k = phraseKey(t)
    const n = k.split(' ').length
    if (!k || seen.has(k) || t.includes('?') || n < 2 || n > 12) continue
    if (/^(si|no|vale|claro|exacto|perfecto|es asi|si es correcto)( .{0,12})?$/.test(k)) continue
    if (!said.includes(k)) continue
    seen.add(k)
    out.push(t)
    if (out.length >= max) break
  }
  return out
}

/** The question sentence(s) inside a longer client line. */
export function questionSentences(text: string): string {
  const qs = text.match(/[¿]?[^.?!¿]*\?/g)?.map((q) => q.trim()).filter((q) => q.length > 3)
  return qs && qs.length ? qs.join(' ') : text
}

/** "No menciona…", "No ha hablado de…": the model noting a gap, not the client objecting. */
const META_OBJECTION = /^\s*(no (menciona|mencion[oó]|ha (hablado|dicho|mencionado|comentado)|habl[oó]|dice|dijo|indica|aclara|especifica|queda claro)|falta|sin (datos|informaci[oó]n)|no se (habl[oó]|mencion[oó]|sabe))/i

/**
 * The recap's story must be the client's: situation A/B said by the client (else the client's own
 * dolor/deseo sentence), objections the client raised (not "no menciona el presupuesto").
 */
export function groundRecapStory(
  p: { situationA: string; situationB: string; objections: string[] },
  transcript: string,
): { situationA: string; situationB: string; objections: string[] } {
  const said = clientText(transcript)
  const own = (v: string, key: ThreeDKey) => (v && quoteInTranscript(v, said) ? v : literalFor(key, transcript) || '')
  return {
    situationA: own(p.situationA, 'dolor'),
    situationB: own(p.situationB, 'deseo'),
    objections: p.objections.filter((o) => !META_OBJECTION.test(o)),
  }
}
