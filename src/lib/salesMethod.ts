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
