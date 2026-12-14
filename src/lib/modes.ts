// Liss Sales Copilot — meeting mode registry.
// Single source of truth for what each meeting type is trying to achieve.
// Pure config, no side effects. Spanish-first (UI language toggle lives elsewhere).

import type { CallPhaseId } from './salesMethod'

export type MeetingModeId = 'validar' | 'brief' | 'cierre' | 'investor'

export type RecapType = 'scorecard' | 'brief' | 'proposal' | 'investor'

export interface ObjectiveItem {
  /** stable id used to track coverage */
  id: string
  /** short label shown in the live tracker (ES) */
  label: string
  /** what "covered" means — also fed to the LLM coverage pass */
  hint: string
  /** which call phase (salesMethod) this checkpoint belongs to */
  phase?: CallPhaseId
  /** this checkpoint is one of the "síes pequeños" of the method */
  yes?: boolean
}

export interface IntakeField {
  id: string
  label: string
  hint: string
}

export interface ModeCategory {
  id: string
  label: string
}

export interface MeetingMode {
  id: MeetingModeId
  /** short name shown on the selector (ES) */
  label: string
  /** one-line goal (ES) */
  tagline: string
  /** lucide-react icon name, resolved in the UI */
  icon: string
  /** persona / mission fragment injected into every prompt for this mode */
  persona: string
  /** the live objective checklist — the conversion engine */
  objectives: ObjectiveItem[]
  /** structured intake, only meaningful for discovery/brief */
  intakeFields?: IntakeField[]
  /** common objections to expect, seeds the rebuttal model + UI hints (ES) */
  objectionSeeds: string[]
  /** detection categories for this mode */
  categories: ModeCategory[]
  /** which after-meeting artifact to produce */
  recapType: RecapType
  /** hidden from the default selector (kept for reuse) */
  hidden?: boolean
  /** the call phases (salesMethod) this meeting runs through */
  phases?: CallPhaseId[]
  /** target share of talk time for Fran over the whole meeting (0..100) */
  franTalkTarget?: number
  /** short coaching rule shown under the mode card */
  rule?: string
}

// Shared sales objection/question categories (ES labels).
const SALES_CATEGORIES: ModeCategory[] = [
  { id: 'precio', label: 'Precio' },
  { id: 'confianza', label: 'Confianza' },
  { id: 'necesidad', label: 'Necesidad' },
  { id: 'tiempo', label: 'Tiempo / plazos' },
  { id: 'competencia', label: 'Competencia' },
  { id: 'mantenimiento', label: 'Mantenimiento / técnico' },
  { id: 'decision', label: 'Decisión / presupuesto' },
  { id: 'senal_compra', label: 'Señal de compra' },
  { id: 'otro', label: 'Otro' },
]

export const MEETING_MODES: Record<MeetingModeId, MeetingMode> = {
  validar: {
    id: 'validar',
    label: 'Cualificación',
    tagline: 'Escuchar 90%, preguntar preciso y detectar las 3D: Dolor, Dinero, Deseo.',
    icon: 'Filter',
    persona:
      'Estás en una llamada de CUALIFICACIÓN (fases 1-3 del método + cierre hacia propuesta). ' +
      'Fran escucha el 80-90% y solo habla para preguntar: preguntas cortas, precisas, una cada vez, sin ' +
      'respuestas largas ni vender todavía. Fran dirige la llamada. Tu misión: que salga con las 3D claras ' +
      '(Dolor cuantificado, Dinero, Deseo con prioridad) y la siguiente reunión de propuesta agendada con ' +
      'todos los decisores. Si el cliente pregunta algo, respuesta mínima y devolver la pelota con una pregunta.',
    objectives: [
      { id: 'marco', label: 'Marco puesto + primer sí', hint: 'Fran explica la llamada (preguntas primero, al final cómo trabaja) y el cliente acepta.', phase: 'f1', yes: true },
      { id: 'contexto', label: 'Contexto del negocio', hint: 'A qué se dedican, cómo captan clientes, ticket medio o volumen.', phase: 'f2' },
      { id: 'dolor', label: 'Dolor y desencadenante', hint: 'Problema principal concreto y por qué buscan solución ahora.', phase: 'f2' },
      { id: 'coste', label: 'Dolor cuantificado', hint: 'Lo que les cuesta en tiempo, clientes o dinero no resolverlo, y qué pasa si sigue igual.', phase: 'f2' },
      { id: 'confirma_dolor', label: '"Sí, es correcto" (dolor)', hint: 'Fran recapitula el dolor y el cliente lo confirma y reconoce el problema.', phase: 'f2', yes: true },
      { id: 'deseo', label: 'Situación ideal', hint: 'El cliente describe qué quiere conseguir y qué cambiaría.', phase: 'f3' },
      { id: 'prioridad', label: 'Prioridad 1-10', hint: 'Recap del deseo y el cliente da una prioridad numérica (alta ≥7).', phase: 'f3', yes: true },
      { id: 'presupuesto', label: 'Presupuesto / rango', hint: 'Se ha preguntado el presupuesto o confirmado un rango asumible.', phase: 'f4' },
      { id: 'decisor', label: 'Decisores identificados', hint: 'Quién decide y paga; si hay socios, que estén en la siguiente.', phase: 'f4' },
      { id: 'siguiente', label: 'Reunión de propuesta agendada', hint: 'Fecha concreta para presentar la propuesta, con todos los decisores.', phase: 'f4', yes: true },
    ],
    objectionSeeds: [
      'Ya tengo página / Instagram',
      'No tengo tiempo para esto ahora',
      'Me lo tengo que pensar / hablarlo con mi socio',
      'No sé si lo necesito',
      '¿Cuánto cuesta? (antes de tiempo)',
    ],
    categories: SALES_CATEGORIES,
    recapType: 'scorecard',
    phases: ['f1', 'f2', 'f3', 'f4'],
    franTalkTarget: 15,
    rule: '80/20 o mejor: tú preguntas, él habla. Recapitula y consigue cada "sí".',
  },

  brief: {
    id: 'brief',
    label: 'Brief',
    tagline: 'Sacar TODO lo necesario para construir su web/preview.',
    icon: 'ClipboardList',
    persona:
      'Estás en una reunión de DESCUBRIMIENTO. Tu objetivo es que Fran salga con un brief completo ' +
      'para construir la web real. No vendas aquí: escucha y rellena los campos del brief. ' +
      'Avisa a Fran de qué datos clave siguen en blanco y qué preguntar para completarlos.',
    objectives: [
      { id: 'negocio', label: 'Negocio y propuesta', hint: 'Qué hace, qué le hace único, a quién sirve.' },
      { id: 'presencia', label: 'Web/redes actuales', hint: 'URLs, qué tiene hoy, qué odia de ello.' },
      { id: 'contenido', label: 'Contenido / servicios', hint: 'Carta, servicios, listados, textos que ya existen.' },
      { id: 'marca', label: 'Marca y referencias', hint: 'Estilo, colores, logos, webs que le gustan.' },
      { id: 'activos', label: 'Fotos / activos', hint: 'Quién tiene las fotos, calidad, hace falta sesión.' },
      { id: 'dominio', label: 'Dominio y email', hint: 'Quién posee el dominio y el correo; acceso.' },
      { id: 'exito', label: 'Definición de éxito', hint: 'Qué resultado haría que esto valga la pena para él.' },
    ],
    intakeFields: [
      { id: 'negocio', label: 'Negocio', hint: 'Nombre, tipo, propuesta de valor, público objetivo.' },
      { id: 'presencia_actual', label: 'Presencia actual', hint: 'Web, Instagram, Google, qué funciona y qué no.' },
      { id: 'servicios', label: 'Servicios / carta', hint: 'Lista de servicios, platos, o listados a mostrar.' },
      { id: 'marca', label: 'Marca', hint: 'Tono, colores, logotipo, referencias que le gustan.' },
      { id: 'contenido', label: 'Contenido must-have', hint: 'Secciones imprescindibles (reservas, pedidos, mapa...).' },
      { id: 'activos', label: 'Fotos / activos', hint: 'Disponibilidad y calidad del material visual.' },
      { id: 'dominio_email', label: 'Dominio / email', hint: 'Propiedad y acceso al dominio y correo.' },
      { id: 'exito', label: 'Éxito', hint: 'Qué define que el proyecto es un éxito para el cliente.' },
    ],
    objectionSeeds: [
      'Eso ya lo verás tú',
      'No tengo fotos buenas',
      'El dominio no sé quién lo lleva',
    ],
    categories: SALES_CATEGORIES,
    recapType: 'brief',
    franTalkTarget: 30,
    rule: 'Rellena el brief: escucha y pide lo que falte.',
  },

  cierre: {
    id: 'cierre',
    label: 'Propuesta',
    tagline: 'Presentar SU solución con SUS palabras, decir el precio y cerrar.',
    icon: 'Handshake',
    persona:
      'Estás en la llamada de PROPUESTA Y CIERRE (fase 4 del método). Las 3D ya se conocen. ' +
      'Fran abre con el recap A (hoy) → B (lo que quiere) y pide permiso. Después presenta la solución a medida ' +
      'usando las palabras y expresiones del propio cliente, beneficios antes que características, y por qué es diferente. ' +
      'Aquí no se hacen preguntas nuevas. Lo ideal es que el cliente pregunte el precio; Fran lo dice y se calla. ' +
      'Ante una objeción: "¿El problema es el dinero o hay algo más?". Si dice sí, cerrar rápido con pasos claros.',
    objectives: [
      { id: 'recap_gap', label: 'Recap A → B + permiso', hint: 'Fran resume situación actual y deseada y el cliente acepta que le cuente la solución.', phase: 'f4', yes: true },
      { id: 'preview', label: 'Solución a medida mostrada', hint: 'Se ha enseñado el preview o la solución adaptada a su caso.', phase: 'f4' },
      { id: 'valor', label: 'Puente dolor → deseo', hint: 'La solución se conecta con SU dolor y SU deseo, con sus palabras.', phase: 'f4' },
      { id: 'opinion', label: '"¿Qué te parece?"', hint: 'Fran pide su opinión antes de hablar de precio.', phase: 'f4' },
      { id: 'precio', label: 'Precio dicho + silencio', hint: 'Se ha dicho el precio con claridad, sin justificarse.', phase: 'f4' },
      { id: 'objeciones', label: 'Objeciones resueltas', hint: 'Se ha preguntado si es el dinero o algo más y se ha resuelto.', phase: 'f4' },
      { id: 'cierre', label: 'Sí del cliente', hint: 'El cliente acepta la propuesta.', phase: 'f4', yes: true },
      { id: 'siguiente', label: 'Pasos claros', hint: 'Factura, contrato, pago e inicio explicados, o siguiente fecha concreta.', phase: 'f4' },
    ],
    objectionSeeds: [
      'Es caro / no me lo puedo permitir',
      '¿Y quién me lo mantiene?',
      'Ya tengo Instagram, no necesito web',
      '¿Y si no me funciona?',
      'Me lo pienso y te digo',
      'El de mi primo me lo hace gratis',
    ],
    categories: SALES_CATEGORIES,
    recapType: 'proposal',
    phases: ['f4'],
    franTalkTarget: 70,
    rule: 'Sus palabras, no las tuyas. Precio, y silencio.',
  },

  investor: {
    id: 'investor',
    label: 'Inversores',
    tagline: 'Modo original: preguntas de inversores en fundraising.',
    icon: 'TrendingUp',
    persona:
      'You are a fundraising coach helping a founder answer investor questions during a pitch call.',
    objectives: [
      { id: 'traction', label: 'Tracción', hint: 'Metrics, growth, revenue covered.' },
      { id: 'market', label: 'Mercado', hint: 'TAM and go-to-market covered.' },
      { id: 'team', label: 'Equipo', hint: 'Why this team covered.' },
      { id: 'ask', label: 'Ask', hint: 'Raise amount and use of funds covered.' },
    ],
    objectionSeeds: [],
    categories: [
      { id: 'defensibility', label: 'Defensibility' },
      { id: 'traction', label: 'Traction' },
      { id: 'team', label: 'Team' },
      { id: 'market', label: 'Market' },
      { id: 'product', label: 'Product' },
      { id: 'financials', label: 'Financials' },
      { id: 'competition', label: 'Competition' },
      { id: 'business_model', label: 'Business Model' },
      { id: 'fundraising', label: 'Fundraising' },
      { id: 'other', label: 'Other' },
    ],
    recapType: 'investor',
    hidden: true,
  },
}

// Every relationship starts with a qualification call; the proposal call comes once the 3D are clear.
export const DEFAULT_MODE_ID: MeetingModeId = 'validar'

export const VISIBLE_MODES: MeetingMode[] = Object.values(MEETING_MODES).filter((m) => !m.hidden)

export function getMode(id: string | null | undefined): MeetingMode {
  if (id && id in MEETING_MODES) return MEETING_MODES[id as MeetingModeId]
  return MEETING_MODES[DEFAULT_MODE_ID]
}

export function categoryLabel(mode: MeetingMode, categoryId: string | null | undefined): string {
  if (!categoryId) return ''
  const found = mode.categories.find((c) => c.id === categoryId)
  return found ? found.label : categoryId
}
