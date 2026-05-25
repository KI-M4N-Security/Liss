import { create } from 'zustand'
import type { Call, CallQuestion, CallAction } from '@/types'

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
  setCall: (call: Call | null) => void
  setCallId: (id: string) => void
  setLive: (live: boolean) => void
  setInvestorName: (name: string) => void
  setInvestorFirm: (firm: string) => void
  addQuestion: (question: CallQuestion) => void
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
  setCall: (call) => set({ currentCall: call }),
  setCallId: (id) => set({ callId: id }),
  setLive: (live) => set({ isLive: live }),
  setInvestorName: (name) => set({ investorName: name }),
  setInvestorFirm: (firm) => set({ investorFirm: firm }),
  addQuestion: (question) =>
    set((state) => ({ questions: [...state.questions, question] })),
  removeQuestion: (id) =>
    set((state) => ({ questions: state.questions.filter(q => q.id !== id) })),
  clearQuestions: () => set({ questions: [] }),
  addTranscript: (text) =>
    set((state) => ({ transcript: state.transcript + text })),
  addInvestorTranscript: (text) =>
    set((state) => ({ investorTranscript: state.investorTranscript + text + '\n' })),
  addConversationEntry: (entry) =>
    set((state) => ({ conversationTimeline: [...state.conversationTimeline, entry] })),
  clearTranscript: () => set({ transcript: '', investorTranscript: '', conversationTimeline: [], questions: [] }),
  addAction: (action) =>
    set((state) => ({ actions: [...state.actions, action] })),
  setAudioLevel: (level) => set({ audioLevel: level }),
  reset: () =>
    set({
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
    }),
}))
