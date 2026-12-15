import { phraseKey } from '@/lib/salesMethod'
import { create } from 'zustand'
import type { Call, CallQuestion, CallAction } from '@/types'
import { DEFAULT_MODE_ID, type MeetingModeId } from '@/lib/modes'
import type { CallPhaseId, ThreeD } from '@/lib/salesMethod'
import type { TwinShotReportStatus } from '@/lib/twinshot'

export interface CallRecapState {
  status: 'idle' | 'running' | 'done' | 'error'
  type?: string
  data?: Record<string, unknown>
  /** the dossier it was saved into (created from the meeting when there was none) */
  clientId?: string
  /** sent back to TwinShot (clients that came from there) */
  twinshot?: TwinShotReportStatus | null
}

/** Output of the live coach tick (/api/chat action "coach"). */
export interface CoachState {
  phase: CallPhaseId | null
  threeD: ThreeD
  questions: { q: string; why: string; target: string }[]
  reinforce: string[]
  mirror: string[]
  solution: { id: string; fit: number; why: string }
  alert: string
  move: string
  franTalk: number | null
  updatedAt: number
}

interface ConversationEntry {
  speaker: 'founder' | 'investor'
  text: string
  timestamp: number
}

interface CallState {
  currentCall: Call | null
  isLive: boolean
  questions: CallQuestion[]
  transcript: string
  investorTranscript: string
  conversationTimeline: ConversationEntry[]
  actions: CallAction[]
  audioLevel: number
  callId: string | null
  investorName: string
  investorFirm: string
  // --- Sales copilot additions ---
  mode: MeetingModeId
  businessName: string
  businessType: string
  previewUrl: string
  coveredObjectives: string[]
  nextMove: string
  clientId: string | null
  coach: CoachState | null
  /** client expressions collected during this call (for mirroring) */
  mirrorTerms: string[]
  /** the after-call result, written by lib/callMemory as soon as the call ends */
  recap: CallRecapState
  setRecap: (recap: CallRecapState) => void
  setClientId: (id: string | null) => void
  setCoach: (coach: CoachState) => void
  setCall: (call: Call | null) => void
  setCallId: (id: string) => void
  setLive: (live: boolean) => void
  setInvestorName: (name: string) => void
  setInvestorFirm: (firm: string) => void
  setMode: (mode: MeetingModeId) => void
  setBusinessName: (name: string) => void
  setBusinessType: (type: string) => void
  setPreviewUrl: (url: string) => void
  setCoveredObjectives: (ids: string[]) => void
  setNextMove: (move: string) => void
  addQuestion: (question: CallQuestion) => void
  /** patch a card in place (live replies stream into it) */
  updateQuestion: (id: string, patch: Partial<CallQuestion>) => void
  removeQuestion: (id: string) => void
  clearQuestions: () => void
  addTranscript: (text: string) => void
  addInvestorTranscript: (text: string) => void
  addConversationEntry: (entry: ConversationEntry) => void
  clearTranscript: () => void
  addAction: (action: CallAction) => void
  setAudioLevel: (level: number) => void
  reset: () => void
}

export const useCallStore = create<CallState>((set) => ({
  currentCall: null,
  isLive: false,
  questions: [],
  transcript: '',
  investorTranscript: '',
  conversationTimeline: [],
  actions: [],
  audioLevel: 0,
  callId: null,
  investorName: '',
  investorFirm: '',
  mode: DEFAULT_MODE_ID,
  businessName: '',
  businessType: '',
  previewUrl: '',
  coveredObjectives: [],
  nextMove: '',
  clientId: null,
  coach: null,
  mirrorTerms: [],
  recap: { status: 'idle' },
  setRecap: (recap) => set({ recap }),
  setClientId: (clientId) => set({ clientId }),
  setCoach: (coach) =>
    set((state) => {
      // keep every literal expression heard this call, newest first, no duplicates
      const seen = new Set<string>()
      const mirrorTerms = [...coach.mirror, ...state.mirrorTerms].filter((t) => {
        const k = phraseKey(t)
        if (!k || seen.has(k)) return false
        seen.add(k)
        return true
      }).slice(0, 30)
      return { coach, mirrorTerms, nextMove: coach.move || state.nextMove }
    }),
  setCall: (call) => set({ currentCall: call }),
  setCallId: (id) => set({ callId: id }),
  setLive: (live) => set({ isLive: live }),
  setInvestorName: (name) => set({ investorName: name }),
  setInvestorFirm: (firm) => set({ investorFirm: firm }),
  setMode: (mode) => set({ mode }),
  setBusinessName: (businessName) => set({ businessName }),
  setBusinessType: (businessType) => set({ businessType }),
  setPreviewUrl: (previewUrl) => set({ previewUrl }),
  setCoveredObjectives: (coveredObjectives) => set({ coveredObjectives }),
  setNextMove: (nextMove) => set({ nextMove }),
  addQuestion: (question) =>
    set((state) => ({ questions: [...state.questions, question] })),
  updateQuestion: (id, patch) =>
    set((state) => ({ questions: state.questions.map((q) => (q.id === id ? { ...q, ...patch } : q)) })),
  removeQuestion: (id) =>
    set((state) => ({ questions: state.questions.filter(q => q.id !== id) })),
  clearQuestions: () => set({ questions: [] }),
  addTranscript: (text) =>
    set((state) => ({ transcript: state.transcript + text })),
  addInvestorTranscript: (text) =>
    set((state) => ({ investorTranscript: state.investorTranscript + text + '\n' })),
  addConversationEntry: (entry) =>
    set((state) => ({ conversationTimeline: [...state.conversationTimeline, entry] })),
  clearTranscript: () => set({ transcript: '', investorTranscript: '', conversationTimeline: [], questions: [], coveredObjectives: [], nextMove: '', coach: null, mirrorTerms: [], recap: { status: 'idle' } }),
  addAction: (action) =>
    set((state) => ({ actions: [...state.actions, action] })),
  setAudioLevel: (level) => set({ audioLevel: level }),
  reset: () =>
    set((state) => ({
      currentCall: null,
      isLive: false,
      questions: [],
      transcript: '',
      investorTranscript: '',
      conversationTimeline: [],
      actions: [],
      audioLevel: 0,
      callId: null,
      investorName: '',
      investorFirm: '',
      // keep the selected meeting mode across calls; clear the prospect-specific data
      mode: state.mode,
      businessName: '',
      businessType: '',
      previewUrl: '',
      coveredObjectives: [],
      nextMove: '',
      clientId: null,
      coach: null,
      mirrorTerms: [],
      recap: { status: 'idle' },
    })),
}))
