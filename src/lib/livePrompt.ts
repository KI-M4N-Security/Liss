// Live prompts built for SPEED on a local model.
//
// Measured on Fran's GTX 1660 SUPER (Qwen3-4B, ~215 tokens/s of reading): a fresh 2.5k-token prompt
// takes ~12 s, but when a prompt starts exactly like the previous one only the new tokens are read.
// So every live task shares ONE layout:
//
//   [system: method + checklist + task definitions + offer + catalog + client]  ← fixed for the call
//   [user:   conversation so far]                                               ← only grows at the end
//   [        "TAREA P: coste"]                                                  ← ~15 tokens, the only change
//
// Task instructions live in the fixed part on purpose: a 250-token instruction at the end costs
// ~1.2 s on every sentence; a 15-token tag costs ~0.1 s.

import type { MeetingMode } from './modes'
import type { ChatMessage } from './llmServer'
import { linesToTranscript, type LiveLine } from './liveMethod'
import { methodRulesText, phasesText, THREE_D } from './salesMethod'

export interface LiveContext {
  businessPrompt: string
  solutionsPrompt: string
  clientPrompt: string
}

/** Above ~14k chars of conversation the window jumps forward to ~7k, so it moves rarely. */
const WINDOW_CHARS = 14000

/**
 * Deterministic, monotonic window: recomputed from scratch on every request, it gives the same
 * start for the same lines, and only jumps (one full re-read) every few hundred lines.
 */
export function windowStart(lines: LiveLine[]): number {
  const lens = lines.map((l) => l.text.length + 10)
  const from = (s: number) => lens.slice(s).reduce((a, b) => a + b, 0)
  let s = 0
  while (from(s) > WINDOW_CHARS) {
    let t = s
    while (t < lines.length - 1 && from(t) > WINDOW_CHARS / 2) t++
    s = t
  }
  return s
}

export function liveSystemPrompt(mode: MeetingMode, ctx: LiveContext): string {
  const context = [ctx.businessPrompt, ctx.solutionsPrompt, ctx.clientPrompt].filter(Boolean).join('\n\n')
  const gates = mode.objectives.filter((o) => o.yes).map((o) => o.id).join(', ')
  const askLine = mode.id === 'cierre'
    ? 'la frase exacta que Fran debería decir ahora (máx 18 palabras), con palabras del cliente'
    : 'UNA pregunta corta (máx 14 palabras), una sola idea, con palabras del cliente, que Fran no haya hecho ya'
  return `Eres Liss, la copiloto de ventas en directo de Fran. Llamada: ${mode.label}.
${mode.persona}

MÉTODO DE FRAN:
${phasesText(mode.phases)}
Reglas:
${methodRulesText()}

REGLA 3D (nivel 0 sin datos, 1 indicio, 2 claro, 3 confirmado por el cliente con sus palabras o una cifra):
${THREE_D.map((d) => `- ${d.key}: ${d.hint}`).join('\n')}

CHECKLIST de esta llamada (id: qué significa):
${mode.objectives.map((o) => `- ${o.id}: ${o.hint}`).join('\n')}

${context}

ESTILO: español de España, natural y humano, sin urgencias, sin superlativos, sin emojis. Nunca inventes datos que no estén arriba.
Preguntas con clase: cortas, una idea, sobre SU negocio y con SUS palabras. Nunca preguntes cuánto gana o factura:
pregunta por lo que le cuesta el problema, lo que ya invierte o qué pasaría si sigue igual.

Recibirás la conversación en curso y, al final, UNA de estas tareas. Haz solo esa:
- "TAREA P: <id>" → lo siguiente que Fran dice para avanzar en ese punto del checklist. Si el id es un «sí» (${gates}),
  la frase EXACTA para pedirlo: recapitula con las palabras del cliente y termina en pregunta (máx 30 palabras).
  Si no, ${askLine}.
  Devuelve SOLO JSON: {"q": "…", "why": "qué destapa, máx 6 palabras"}
- "TAREA R | «frase»" → en TEXTO NORMAL (nunca JSON), lo que Fran contesta AHORA a esa frase del cliente, en primera
  persona y empezando por la respuesta: 1-2 frases naturales (máx 35 palabras), con datos reales del perfil y del catálogo.
  Nunca repitas la frase del cliente. Si te pregunta algo y no tienes el dato exacto, da una respuesta honesta y concreta
  (por ejemplo "lo confirmo hoy mismo") y devuelve una pregunta. Si es una objeción, reconócela sin discutir y pregunta
  qué hay detrás. Sin comillas. Si esa frase la dijo Fran y no el cliente, responde solo: -
- "TAREA D | minuto N | cubierto: ids" → lee toda la conversación y devuelve SOLO este JSON:
  {"checks": {"<id pendiente>": "cita LITERAL corta de la conversación que lo demuestra, o ''"},
   "threeD": {"dolor": {"level": 0-3, "evidence": "cita literal DEL CLIENTE, máx 15 palabras, o ''", "missing": "qué falta, máx 10 palabras"},
              "dinero": {…}, "deseo": {…}},
   "mirror": ["expresiones LITERALES del cliente para reutilizar, máx 5"],
   "solution": {"id": "id del catálogo que mejor encaja o ''", "fit": 0-100, "why": "máx 15 palabras"},
   "alert": "aviso corto si Fran se salta el método (habla demasiado, vende antes de tiempo, no recapitula, no pide el sí) o ''"}`
}

function conversationBlock(lines: LiveLine[]): string {
  const start = windowStart(lines)
  const head = start > 0 ? '(…inicio de la llamada omitido; lo ya cubierto va en la tarea…)\n' : ''
  return `Conversación (Fran = vendedor, Cliente = prospecto, Voz = micrófono único, puede ser cualquiera):\n${head}${linesToTranscript(lines.slice(start))}\n`
}

export function liveMessages(mode: MeetingMode, ctx: LiveContext, lines: LiveLine[], task: string): ChatMessage[] {
  return [
    { role: 'system', content: liveSystemPrompt(mode, ctx) },
    { role: 'user', content: `${conversationBlock(lines)}\n${task}` },
  ]
}

// ---------------------------------------------------------------------------
// Task tags (the only volatile part — keep them tiny)
// ---------------------------------------------------------------------------

export function nextQuestionTask(stepId: string | null): string {
  return `TAREA P: ${stepId || 'cierre'}`
}

export const REPLY_TASK = 'TAREA R (texto, habla Fran):'

/** Reply tag carrying the client's sentence, so a small model answers it instead of echoing it. */
export function replyTask(said: string): string {
  const clean = said.replace(/\s+/g, ' ').trim().slice(0, 240)
  return `TAREA R | «${clean}» → Fran contesta (texto):`
}

export function deepTask(opts: { minutes: number; covered: string[] }): string {
  return `TAREA D | minuto ${opts.minutes} | cubierto: ${opts.covered.join(', ') || 'nada'}`
}

export const WARM_TASK = 'TAREA R (texto, habla Fran):'
