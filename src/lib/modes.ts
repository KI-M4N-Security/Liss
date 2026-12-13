// Liss Sales Copilot — meeting mode registry.
// Single source of truth for what each meeting type is trying to achieve.
// Pure config, no side effects. Spanish-first (UI language toggle lives elsewhere).

export type MeetingModeId = 'validar' | 'brief' | 'cierre' | 'investor'

export type RecapType = 'scorecard' | 'brief' | 'proposal' | 'investor'

export interface ObjectiveItem {
  /** stable id used to track coverage */
  id: string
  /** short label shown in the live tracker (ES) */
  label: string
  /** what "covered" means — also fed to the LLM coverage pass */
  hint: string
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
    label: 'Validar',
    tagline: '¿Merece la pena invertir en este cliente? GO / NO-GO.',
    icon: 'Filter',
    persona:
      'Estás en una reunión corta de CUALIFICACIÓN. Tu objetivo es ayudar a Fran a decidir, ' +
      'rápido y sin perder tiempo, si este negocio merece una propuesta completa. Céntrate en ' +
      'detectar quién decide, si hay un dolor real con su presencia online, si el presupuesto encaja ' +
      'y si hay urgencia. Empuja a Fran a preguntar lo que falte; avisa de señales de descalificación.',
    objectives: [
      { id: 'decisor', label: 'Decisor confirmado', hint: '¿Hablamos con quien decide/paga? ¿Hay socios?' },
      { id: 'dolor', label: 'Dolor real detectado', hint: 'Problema concreto con su web/presencia actual o su falta.' },
      { id: 'presupuesto', label: 'Presupuesto encaja', hint: 'Capacidad y disposición para ~€450 setup + €49/mes.' },
      { id: 'urgencia', label: 'Plazo / urgencia', hint: '¿Cuándo lo necesita? ¿Hay un evento o temporada?' },
      { id: 'actual', label: 'Quién lo mantiene hoy', hint: 'Quién gestiona su web/redes ahora y por qué no funciona.' },
    ],
    objectionSeeds: [
      'Ya tengo página / Instagram',
      'No tengo tiempo para esto ahora',
      'Me lo tengo que pensar / hablarlo con mi socio',
      'No sé si lo necesito',
    ],
    categories: SALES_CATEGORIES,
    recapType: 'scorecard',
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
  },

  cierre: {
    id: 'cierre',
    label: 'Cierre',
    tagline: 'Enseñar el preview, rebatir objeciones y PEDIR el cierre.',
    icon: 'Handshake',
    persona:
      'Estás en la reunión de PRESENTACIÓN Y CIERRE. Fran enseña el preview personalizado. ' +
      'Tu objetivo es maximizar el cierre: liga el valor a su dolor, ayuda a presentar el precio con ' +
      'seguridad (€450 setup + €49/mes), rebate objeciones al instante, detecta señales de compra y ' +
      'empuja a Fran a PEDIR el cierre y agendar el siguiente paso. No dejes que la reunión acabe sin pedir el cierre.',
    objectives: [
      { id: 'preview', label: 'Preview mostrado', hint: 'Se ha enseñado el preview personalizado.' },
      { id: 'valor', label: 'Valor ligado a su dolor', hint: 'Conecta la web con el problema concreto del cliente.' },
      { id: 'precio', label: 'Precio presentado', hint: 'Se ha dicho el precio con claridad (€450 + €49/mes).' },
      { id: 'objeciones', label: 'Objeciones resueltas', hint: 'Se han abordado las dudas principales.' },
      { id: 'cierre', label: 'Cierre pedido', hint: 'Se ha pedido explícitamente la decisión / el sí.' },
      { id: 'siguiente', label: 'Siguiente paso agendado', hint: 'Fecha/acción concreta acordada.' },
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

export const DEFAULT_MODE_ID: MeetingModeId = 'cierre'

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
