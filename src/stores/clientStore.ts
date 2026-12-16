import { phraseKey } from '@/lib/salesMethod'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { ThreeD, ThreeDKey } from '@/lib/salesMethod'
import { twinshotPromptLines, type TwinShotLink } from '@/lib/twinshot'
import { loadSolutions } from '@/lib/solutions'

export type ClientStage = 'nuevo' | 'cualificacion' | 'propuesta' | 'cliente' | 'perdido'

export const STAGES: { id: ClientStage; label: string }[] = [
  { id: 'nuevo', label: 'Nuevo' },
  { id: 'cualificacion', label: 'Cualificación' },
  { id: 'propuesta', label: 'Propuesta' },
  { id: 'cliente', label: 'Cliente' },
  { id: 'perdido', label: 'Perdido' },
]

export interface PrepQuestion {
  q: string
  /** why this question lands / what it uncovers */
  why: string
  /** which D or checkpoint it targets */
  target: ThreeDKey | 'decisor' | 'urgencia' | 'contexto'
}

export interface ClientPrep {
  fitSolutionId: string
  fitWhy: string
  hypothesis: Record<ThreeDKey, string>
  opener: string
  questions: PrepQuestion[]
  reinforce: string[]
  avoid: string[]
  valueProof: string
  generatedAt: string
  /** 'twinshot' = assembled from the lead dossier (no questions yet); absent = written by Liss */
  source?: 'twinshot'
}

export interface ClientHistoryEntry {
  date: string
  mode: string
  summary: string
  verdict?: string
}

/** What the last meeting left on the table — read by the prep, the live copilot and the proposal. */
export interface MeetingFacts {
  date: string
  mode: string
  callId?: string
  verdict?: string
  /** where they are today, in their words */
  situationA?: string
  /** where they want to be */
  situationB?: string
  objections: string[]
  decisores?: string
  nextStep?: string
  /** what Fran promised to send or do */
  promised: string[]
  followUp?: string
}

/** The one-pager Fran sends after the calls (/propuesta/[id]). Price always comes from the catalog. */
export interface ProposalDoc {
  solutionId: string
  headline: string
  today: string
  goal: string
  plan: { title: string; detail: string }[]
  why: string[]
  answers: string[]
  next: string
  generatedAt: string
}

export interface Client {
  id: string
  name: string
  contact: string
  role: string
  sector: string
  web: string
  stack: string
  size: string
  location: string
  source: string
  /** raw answers from the Calendly booking form */
  calendly: string
  notes: string
  stage: ClientStage
  threeD?: ThreeD
  /** the client's own words and expressions, captured live — for mirroring */
  vocabulary: string[]
  recommendedSolutionId?: string
  prep?: ClientPrep
  lastMeeting?: MeetingFacts
  proposalDoc?: ProposalDoc
  /** lead id in TwinShot, when the client came from there (the upsert key) */
  twinshotId?: number
  twinshot?: TwinShotLink
  history: ClientHistoryEntry[]
  updatedAt: string
}

export function newClient(partial: Partial<Client> = {}): Client {
  return {
    id: `cli-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: '',
    contact: '',
    role: '',
    sector: '',
    web: '',
    stack: '',
    size: '',
    location: 'Dénia',
    source: '',
    calendly: '',
    notes: '',
    stage: 'nuevo',
    vocabulary: [],
    history: [],
    updatedAt: new Date().toISOString(),
    ...partial,
  }
}

interface ClientState {
  clients: Client[]
  add: (c: Client) => void
  update: (id: string, patch: Partial<Client>) => void
  remove: (id: string) => void
  get: (id: string | null | undefined) => Client | undefined
  /** merge vocabulary without duplicates (case-insensitive), newest first, capped */
  addVocabulary: (id: string, terms: string[]) => void
  addHistory: (id: string, entry: ClientHistoryEntry) => void
}

const SEED: Client[] = [
  newClient({
    id: 'cli-seed-capepa',
    name: 'Ca Pepa Teresa',
    sector: 'Restaurante',
    location: 'Marina Alta',
    notes: 'Primer objetivo de la ruta de restaurantes: rediseño de web + mantenimiento mensual.',
  }),
]

export const useClientStore = create<ClientState>()(
  persist(
    (set, get) => ({
      clients: SEED,
      add: (c) => set((s) => ({ clients: [c, ...s.clients] })),
      update: (id, patch) =>
        set((s) => ({
          clients: s.clients.map((c) => (c.id === id ? { ...c, ...patch, updatedAt: new Date().toISOString() } : c)),
        })),
      remove: (id) => set((s) => ({ clients: s.clients.filter((c) => c.id !== id) })),
      get: (id) => (id ? get().clients.find((c) => c.id === id) : undefined),
      addVocabulary: (id, terms) =>
        set((s) => ({
          clients: s.clients.map((c) => {
            if (c.id !== id) return c
            const seen = new Set<string>()
            const merged = [...terms, ...c.vocabulary].filter((t) => {
              const k = phraseKey(t)
              if (!k || seen.has(k)) return false
              seen.add(k)
              return true
            })
            return { ...c, vocabulary: merged.slice(0, 40), updatedAt: new Date().toISOString() }
          }),
        })),
      addHistory: (id, entry) =>
        set((s) => ({
          clients: s.clients.map((c) =>
            c.id === id ? { ...c, history: [entry, ...c.history].slice(0, 30), updatedAt: new Date().toISOString() } : c
          ),
        })),
    }),
    { name: 'liss-clients' }
  )
)

/** Compact dossier for prompts. */
export function clientToPrompt(c: Client | undefined | null): string {
  if (!c) return ''
  const lines = [
    `FICHA DEL CLIENTE: ${c.name}${c.sector ? ` (${c.sector})` : ''}${c.location ? ` — ${c.location}` : ''}`,
    c.contact ? `- Contacto: ${c.contact}${c.role ? `, ${c.role}` : ''}` : '',
    c.web ? `- Web: ${c.web}` : '',
    c.stack ? `- Herramientas/plataforma actual: ${c.stack}` : '',
    c.size ? `- Tamaño: ${c.size}` : '',
    c.source ? `- Origen del contacto: ${c.source}` : '',
    c.calendly ? `- Respuestas del formulario de reserva: ${c.calendly.slice(0, 800)}` : '',
    c.notes ? `- Notas de Fran: ${c.notes.slice(0, 800)}` : '',
    c.threeD
      ? `- 3D de la reunión anterior: dolor ${c.threeD.dolor.level}/3 ("${c.threeD.dolor.evidence}"), dinero ${c.threeD.dinero.level}/3 ("${c.threeD.dinero.evidence}"), deseo ${c.threeD.deseo.level}/3 ("${c.threeD.deseo.evidence}")`
      : '',
    c.vocabulary.length ? `- Sus palabras y expresiones (úsalas): ${c.vocabulary.slice(0, 15).join(' · ')}` : '',
    c.history.length ? `- Última reunión (${c.history[0].mode}): ${c.history[0].summary.slice(0, 400)}` : '',
    ...meetingFactsLines(c.lastMeeting),
    ...twinshotPromptLines(c.twinshot, loadSolutions()),
  ]
  return lines.filter(Boolean).join('\n')
}

function meetingFactsLines(m: MeetingFacts | undefined): string[] {
  if (!m) return []
  return [
    m.situationA ? `- Su situación hoy (dicho por él/ella): ${m.situationA.slice(0, 300)}` : '',
    m.situationB ? `- Lo que quiere conseguir: ${m.situationB.slice(0, 300)}` : '',
    m.objections.length ? `- Dudas que puso la última vez (resuélvelas antes de que salgan): ${m.objections.slice(0, 4).join(' · ')}` : '',
    m.decisores ? `- Quién decide: ${m.decisores.slice(0, 200)}` : '',
    m.nextStep ? `- Quedamos en: ${m.nextStep.slice(0, 200)}` : '',
    m.promised.length ? `- Fran prometió: ${m.promised.slice(0, 4).join(' · ')}` : '',
  ].filter(Boolean)
}
