// Calendly booking questions — designed to categorize each client BEFORE the call.
// Fran pastes these into Calendly (Event type → Booking questions); Liss never touches the account.
// Each answer maps to a decision: which solution family, which pitch angle, which tier,
// who decides and how urgent it is — so the qualification call starts at Fase 2, not at zero.

export interface IntakeQuestion {
  id: string
  question: string
  type: 'texto corto' | 'texto largo' | 'opción única'
  options?: string[]
  required: boolean
  /** what Liss does with the answer */
  usedFor: string
}

export const CALENDLY_QUESTIONS: IntakeQuestion[] = [
  {
    id: 'negocio',
    question: '¿Cómo se llama tu negocio y cuál es su web (si tiene)?',
    type: 'texto corto',
    required: true,
    usedFor: 'Ficha + revisar su web antes de la llamada.',
  },
  {
    id: 'sector',
    question: '¿A qué se dedica tu negocio?',
    type: 'opción única',
    options: ['Restaurante / hostelería', 'Inmobiliaria', 'Comercio local', 'Otro'],
    required: true,
    usedFor: 'Familia de solución: web local o Paradax.',
  },
  {
    id: 'situacion',
    question: '¿Cómo gestionáis hoy vuestra web y los contactos que llegan?',
    type: 'opción única',
    options: [
      'No tenemos web',
      'Web con plantilla o plataforma (Wix, portal, CRM con web…)',
      'Web propia hecha a medida',
      'No lo sé / lo lleva otra persona',
    ],
    required: true,
    usedFor: 'Ángulo de la llamada: crear, diferenciarse de la plantilla, o complementar lo que ya tienen.',
  },
  {
    id: 'tamano',
    question: '¿Cuántas personas trabajáis en el negocio?',
    type: 'opción única',
    options: ['Solo yo', '2-5', '6-15', 'Más de 15'],
    required: true,
    usedFor: 'Nivel de solución (p. ej. Essential, Pro o Bespoke) y tono (tú / vosotros).',
  },
  {
    id: 'reto',
    question: 'En una frase: ¿qué te gustaría resolver o mejorar?',
    type: 'texto largo',
    required: true,
    usedFor: 'Hipótesis del Dolor y del Deseo; Liss prepara las preguntas para profundizar.',
  },
  {
    id: 'decision',
    question: '¿Quién más participa en esta decisión?',
    type: 'opción única',
    options: ['Decido yo', 'Lo decido con un socio/a', 'Lo decide otra persona'],
    required: true,
    usedFor: 'Decisor: si no está, invitarle a la llamada de propuesta.',
  },
  {
    id: 'cuando',
    question: '¿Para cuándo te gustaría tenerlo funcionando?',
    type: 'opción única',
    options: ['Este mes', 'En 1-3 meses', 'Sin fecha, estoy mirando opciones'],
    required: true,
    usedFor: 'Urgencia y prioridad (parte del Deseo).',
  },
  {
    id: 'inmuebles',
    question: 'Solo inmobiliarias: ¿cuántas propiedades tenéis activas aproximadamente?',
    type: 'opción única',
    options: ['Menos de 50', '50-250', 'Más de 250', 'No aplica'],
    required: false,
    usedFor: 'Plan de Paradax que encaja por volumen.',
  },
]

export function calendlyQuestionsAsText(): string {
  return CALENDLY_QUESTIONS.map((q, i) => {
    const opts = q.options ? `\n   Opciones: ${q.options.join(' / ')}` : ''
    return `${i + 1}. ${q.question} (${q.type}${q.required ? ', obligatoria' : ', opcional'})${opts}`
  }).join('\n')
}
