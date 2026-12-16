// Solutions catalog — everything Fran can offer, so Liss can match the right one to each client.
// Seeded from the real offers (restaurant Suite + Web, Paradax tiers from MASTER-ROADMAP /
// PITCH-STRATEGY-WEEK). Editable in /dashboard/playbook, stored in localStorage.

import { markSettingsChanged } from './syncEvents.ts'

export interface Solution {
  id: string
  name: string
  /** product line, used to group in the UI */
  line: string
  price: string
  /** who it is for (fit signals) */
  idealFor: string
  /** pains it removes — matched against the client's Dolor */
  pains: string[]
  /** outcomes it delivers — matched against the client's Deseo */
  outcomes: string[]
  /** facts Fran can lean on (only real facts) */
  proof: string[]
  /** when NOT to offer it */
  notFor: string
  /** things never to say when selling this */
  avoid: string[]
  /** the low-friction next step that usually precedes the sale */
  gateway: string
  active: boolean
}

export const DEFAULT_SOLUTIONS: Solution[] = [
  {
    id: 'suite-sala',
    name: 'Suite: web + sala, reservas y carta',
    line: 'Restaurantes',
    price: '690 € de puesta en marcha + 89 €/mes',
    idealFor:
      'Restaurantes y bares de la Marina Alta que reservan por teléfono o WhatsApp y lo apuntan en papel. La que se propone primero. ' +
      'También para los que ya tienen buena web: a esos no se les vende una web, se les vende el control de su sala.',
    pains: [
      'Reservas por teléfono y por WhatsApp apuntadas en papel',
      'Dobles reservas y mesas que se quedan vacías',
      'Grupos grandes que hay que encajar juntando mesas a mano',
      'Llamadas en mitad del servicio que nadie puede coger',
      'El dueño no ve cómo va la noche si no está en el local',
      'Mensajes de WhatsApp y reseñas repartidos y sin contestar',
    ],
    outcomes: [
      'Ver toda la noche en el móvil: mesas libres, reservadas y sentadas',
      'Todas las reservas en un solo sitio, sin papel ni dobles reservas',
      'Grupos grandes colocados solos: la Sala junta mesas',
      'Web, carta, mensajes de WhatsApp y reseñas llevados desde el mismo móvil',
    ],
    proof: [
      'Incluye su web, el mapa de sala, reservas, carta, mensajes de WhatsApp y reseñas',
      'Mapa de sala en directo (libre / reservada / sentada) con barra de horas y walk-ins',
      'Asignación de mesas que junta mesas para grupos grandes',
      'Todo se lleva desde el móvil',
      'Preview con su marca antes de pagar (las reservas que salen son datos de ejemplo)',
      'Trato directo con Fran, en Dénia',
    ],
    notFor: 'Negocios sin sala ni reservas (comercios, solo para llevar): ahí, la Web.',
    avoid: [
      'Presentar las reservas del preview como reales: son datos de ejemplo',
      'Prometer cifras de reservas o de facturación que no tengamos',
      'Hablar de web a un restaurante que ya tiene buena web: el tema es su sala',
    ],
    gateway: 'Enseñarle en el móvil el preview con su sala: una noche con datos de ejemplo',
    active: true,
  },
  {
    id: 'web-local',
    name: 'Web + mantenimiento (plantilla Hub)',
    line: 'Webs locales',
    price: '450 € de puesta en marcha + 49 €/mes',
    idealFor:
      'Restaurantes, bares y comercios de la Marina Alta sin web, con web anticuada/no adaptada a móvil, o que dependen solo de Instagram, Google o plataformas. ' +
      'En restaurantes, la alternativa cuando la Suite es demasiado para ellos.',
    pains: [
      'No aparecen bien en Google o el turista no los encuentra en su idioma',
      'Carta/servicios desactualizados o en PDF',
      'Dependen de plataformas con comisión para reservas o pedidos',
      'Nadie les mantiene la web; cada cambio es un problema',
      'La imagen online no refleja la calidad real del negocio',
    ],
    outcomes: [
      'Más reservas y contactos directos, sin comisión',
      'Imagen a la altura del negocio',
      'Olvidarse de la parte técnica: cambios incluidos cada mes',
    ],
    proof: [
      'Preview con su marca preparado antes de la reunión: lo ven antes de pagar',
      'Trato directo con Fran, en Dénia',
      'Hosting, dominio, cambios y soporte incluidos en la cuota',
    ],
    notFor:
      'Negocios que necesitan un e-commerce grande o integraciones a medida complejas. ' +
      'Restaurantes cuya web ya es mejor que la nuestra: a esos, la Suite, nunca la Web.',
    avoid: ['Decir que su web actual es "mala" o "vieja": mejor "se ha quedado corta"'],
    gateway: 'Enseñar el preview personalizado y ajustar 2-3 detalles juntos',
    active: true,
  },
  {
    id: 'paradax-essential',
    name: 'Paradax Essential',
    line: 'Paradax (inmobiliarias)',
    price: '149 €/mes · 14 días gratis + primer mes al 50%',
    idealFor:
      'Agencias pequeñas o agentes individuales (hasta ~50 fichas) y agencias con web propia (WordPress/a medida) que quieren mantenerla.',
    pains: [
      'Fichas reescritas a mano en varios idiomas',
      'Leads internacionales (DE/NL/FR/EN) que se pierden entre emails y WhatsApp',
      'Sin CRM: Excel, email y WhatsApp manual',
      'Dependencia de portales con leads caros',
    ],
    outcomes: [
      'Ficha multilingüe generada al subir la propiedad',
      'Cada lead internacional atendido en su idioma y dentro de su embudo',
      'Mantener su web y su estética: Paradax trabaja encima',
    ],
    proof: [
      '5 idiomas (ES/EN/DE/FR/NL) incluidos',
      'Trabaja encima de su web actual, no la sustituye',
      'Hecho en Dénia; trato directo',
    ],
    notFor: 'Agencias con más de 250 fichas o multi-zona (→ Bespoke).',
    avoid: [
      'Nombrar a su proveedor actual por su nombre: decir "vuestra plataforma actual"',
      'Criticar su web propia: el ángulo es "falta la otra mitad"',
    ],
    gateway: 'Convertir gratis una ficha suya a 5 idiomas en 24 h como muestra',
    active: true,
  },
  {
    id: 'paradax-pro',
    name: 'Paradax Pro (precio fundador)',
    line: 'Paradax (inmobiliarias)',
    price: '249 €/mes los 3 primeros meses, luego 349 €/mes · setup 0 €',
    idealFor:
      'Agencias con plantilla compartida (la misma web que otras agencias de la zona) o stacks caros de CRM + web + SEO; hasta 250 fichas.',
    pains: [
      'Su web es la misma plantilla que la de otras agencias de la zona',
      'Factura acumulada de CRM + plantilla + módulos + SEO',
      'Comprador internacional compara varias webs y no los distingue',
    ],
    outcomes: [
      'Escaparate propio con su marca, en 5 idiomas',
      'Coste mensual previsible sin módulos extra',
      'Migración de sus fichas sin que toquen nada',
    ],
    proof: [
      'Setup 0 €, sin módulos cobrables',
      'Migración de fichas desde su plataforma actual',
      'Una sola operación de 250.000 € al 3% de comisión paga muchos meses de servicio',
    ],
    notFor: 'Agentes individuales con poca cartera (→ Essential).',
    avoid: [
      'Atacar la calidad de su proveedor actual: atacar el coste acumulado y la plantilla compartida',
      'Dar un precio cerrado antes del shadow day si no hay contexto suficiente',
    ],
    gateway: 'Medio día de shadow en su oficina para ver cómo trabajan, y propuesta en 48 h',
    active: true,
  },
  {
    id: 'paradax-bespoke',
    name: 'Paradax Bespoke',
    line: 'Paradax (inmobiliarias)',
    price: 'Desde 599 €/mes · build fee −15% + primer mes gratis',
    idealFor: 'Agencias grandes (más de 250 fichas), multi-zona o con necesidades de web a medida.',
    pains: [
      'Varias zonas/oficinas con webs y procesos dispersos',
      'Necesidades de marca y funcionalidades a medida',
    ],
    outcomes: ['Plataforma a medida que unifica marca, fichas y leads'],
    proof: ['Build fee rebajado y primer mes gratis como cliente fundador'],
    notFor: 'Agencias pequeñas o familiares: enseñarles 599 € cierra la puerta.',
    avoid: ['Mencionar este plan a agencias pequeñas'],
    gateway: 'Reunión con todos los socios/decisores + shadow day',
    active: true,
  },
]

/** Earlier built-in versions, so a saved catalog that was never edited picks up the new text. */
const PREVIOUS_DEFAULTS: Solution[] = [
  {
    id: 'web-local',
    name: 'Web + mantenimiento para negocio local',
    line: 'Webs locales',
    price: '450 € de puesta en marcha + 49 €/mes',
    idealFor:
      'Restaurantes, bares y comercios de la Marina Alta sin web, con web anticuada/no adaptada a móvil, o que dependen solo de Instagram, Google o plataformas.',
    pains: [
      'No aparecen bien en Google o el turista no los encuentra en su idioma',
      'Carta/servicios desactualizados o en PDF',
      'Dependen de plataformas con comisión para reservas o pedidos',
      'Nadie les mantiene la web; cada cambio es un problema',
      'La imagen online no refleja la calidad real del negocio',
    ],
    outcomes: [
      'Más reservas y contactos directos, sin comisión',
      'Imagen a la altura del negocio',
      'Olvidarse de la parte técnica: cambios incluidos cada mes',
    ],
    proof: [
      'Preview con su marca preparado antes de la reunión: lo ven antes de pagar',
      'Trato directo con Fran, en Dénia',
      'Hosting, dominio, cambios y soporte incluidos en la cuota',
    ],
    notFor: 'Negocios que necesitan un e-commerce grande o integraciones a medida complejas.',
    avoid: ['Decir que su web actual es "mala" o "vieja": mejor "se ha quedado corta"'],
    gateway: 'Enseñar el preview personalizado y ajustar 2-3 detalles juntos',
    active: true,
  },
]

/**
 * A saved catalog (localStorage / cloud) keeps Fran's edits, but gains the built-in offers it lacks
 * (new ones go first, in catalog order) and refreshes built-in entries he never touched.
 */
export function upgradeSolutions(saved: Solution[], defaults: Solution[] = DEFAULT_SOLUTIONS, previous: Solution[] = PREVIOUS_DEFAULTS): Solution[] {
  const same = (a: Solution, b: Solution) => JSON.stringify(a) === JSON.stringify(b)
  const fresh = new Map(defaults.map((d) => [d.id, d]))
  const kept = saved.map((x) => {
    const d = fresh.get(x.id)
    return d && previous.some((p) => p.id === x.id && same(p, x)) ? d : x
  })
  const have = new Set(saved.map((x) => x.id))
  return [...defaults.filter((d) => !have.has(d.id)), ...kept]
}

const STORAGE_KEY = 'liss-solutions'


export function loadSolutions(): Solution[] {
  if (typeof window === 'undefined') return DEFAULT_SOLUTIONS
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_SOLUTIONS
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) && parsed.length ? upgradeSolutions(parsed as Solution[]) : DEFAULT_SOLUTIONS
  } catch {
    return DEFAULT_SOLUTIONS
  }
}

export function saveSolutions(list: Solution[]): void {
  if (typeof window === 'undefined') return
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list))
  markSettingsChanged()
}

export function newSolution(): Solution {
  return {
    id: `sol-${Math.random().toString(36).slice(2, 8)}`,
    name: 'Nueva solución',
    line: 'General',
    price: '',
    idealFor: '',
    pains: [],
    outcomes: [],
    proof: [],
    notFor: '',
    avoid: [],
    gateway: '',
    active: true,
  }
}

/** Compact catalog for prompts (keeps tokens low for the local model). */
export function solutionsToPrompt(list: Solution[]): string {
  const active = list.filter((s) => s.active)
  if (!active.length) return ''
  return [
    'CATÁLOGO DE SOLUCIONES DE FRAN (elige solo entre estas, por id):',
    ...active.map((s) =>
      [
        `* id "${s.id}" — ${s.name} [${s.line}] — ${s.price}`,
        `  Para: ${s.idealFor}`,
        s.pains.length ? `  Dolores que quita: ${s.pains.join('; ')}` : '',
        s.outcomes.length ? `  Resultados: ${s.outcomes.join('; ')}` : '',
        s.proof.length ? `  Pruebas: ${s.proof.join('; ')}` : '',
        s.notFor ? `  No encaja si: ${s.notFor}` : '',
        s.avoid.length ? `  No decir: ${s.avoid.join('; ')}` : '',
        s.gateway ? `  Paso previo típico: ${s.gateway}` : '',
      ]
        .filter(Boolean)
        .join('\n')
    ),
  ].join('\n')
}
