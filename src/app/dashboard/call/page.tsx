'use client'

import { useState, useRef, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Square, Sparkles, AlertTriangle, Copy, Check,
  MessageSquare, FileText, Send, User, Monitor,
  Radio, RadioTower, X, Trash2, Bookmark
} from 'lucide-react'
import { useCallStore } from '@/stores/callStore'
import { useSpeechRecognition } from '@/hooks/useSpeechRecognition'
import { useDeepgramCapture } from '@/hooks/useDeepgramCapture'
import { useDualAudioCapture } from '@/hooks/useDualAudioCapture'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/components/providers'
import { AfterCallPanel } from '@/components/call/AfterCallPanel'
import { ModeSelector, ObjectiveTracker, NextMoveCard, PrepCheatSheet } from '@/components/call/SalesCopilot'
import {
  PhaseRail, TalkMeter, ThreeDPanel, CoachQuestions, CoachAlert, ReinforceCard, MirrorPanel, SolutionMatch,
} from '@/components/call/LiveCoach'
import { getMode, categoryLabel, type MeetingMode } from '@/lib/modes'
import { llmHeaders, salesContextPayload } from '@/lib/llmClient'
import { loadSolutions, type Solution } from '@/lib/solutions'
import { emptyThreeD, questionSentences, threeDReady, type CallPhaseId } from '@/lib/salesMethod'
import { useClientStore } from '@/stores/clientStore'
import type { CallQuestion, QuestionCategory } from '@/types'
import { toast } from 'sonner'

interface EvidenceItem {
  source: string
  content: string
  document_id: string
}

function nowMs() {
  return new Date().getTime()
}

// Cheap client-side gate before we spend an LLM call on detection.
// English question words OR Spanish question words OR objection/buying-signal cues.
const EN_QWORDS = ['what', 'why', 'how', 'where', 'when', 'who', 'tell', 'describe', 'explain', 'walk', 'share', 'give', 'talk']
const ES_QWORDS = ['qué', 'que', 'cómo', 'como', 'cuánto', 'cuanto', 'cuándo', 'cuando', 'dónde', 'donde', 'por qué', 'porqué', 'quién', 'quien', 'cuál', 'cual', 'cuáles']
const ES_CUES = [
  'caro', 'precio', 'cuesta', 'coste', 'barato', 'gratis', 'presupuesto',
  'pensar', 'pienso', 'piénsalo', 'tiempo', 'no sé', 'no se', 'ya tengo', 'ya tenemos',
  'mantener', 'mantiene', 'manten', 'necesito', 'necesidad', 'necesitamos', 'duda', 'dudas',
  'pero', 'problema', 'socio', 'hablarlo', 'empezar', 'empezamos', 'me gusta', 'interesa',
  'contratar', 'firmar', 'pago', 'pagar', 'pagamos', 'cuándo podríamos', 'y si no',
]

function shouldConsider(text: string, isSales: boolean): boolean {
  const lower = text.toLowerCase().trim()
  if (!lower) return false
  if (lower.includes('?')) return true
  const padded = ` ${lower} `
  const words = isSales ? [...ES_QWORDS, ...EN_QWORDS, ...ES_CUES] : EN_QWORDS
  return words.some((w) => padded.includes(` ${w} `) || padded.includes(` ${w}`))
}

function safeAnswer(value: unknown): string {
  if (typeof value === 'string') return value
  if (value === null || value === undefined) return ''
  return String(value)
}

const ITEM_LABELS: Record<string, string> = {
  question: 'Pregunta detectada',
  objection: 'Objeción detectada',
  signal: 'Señal de compra',
}

function QuestionCard({ question, mode, onDelete, onAddToBank }: { question: CallQuestion; mode: MeetingMode; onDelete?: (id: string) => void; onAddToBank?: (q: CallQuestion) => void }) {
  const [copiedShort, setCopiedShort] = useState(false)
  const [copiedStrong, setCopiedStrong] = useState(false)

  const headerLabel = ITEM_LABELS[question.itemType || 'question'] || ITEM_LABELS.question

  const riskStyles: Record<string, string> = {
    low: 'bg-green-500/10 text-green-400 border-green-500/20',
    medium: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20',
    high: 'bg-red-500/10 text-red-400 border-red-500/20',
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      className="glass-card rounded-2xl overflow-hidden border-gold/10"
    >
      <div className="p-5">
        <div className="flex items-start justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className={`w-2 h-2 rounded-full animate-pulse ${question.itemType === 'objection' ? 'bg-destructive' : question.itemType === 'signal' ? 'bg-green-400' : 'bg-gold'}`} />
            <span className={`text-xs font-medium uppercase tracking-wider ${question.itemType === 'objection' ? 'text-destructive' : question.itemType === 'signal' ? 'text-green-400' : 'text-gold'}`}>
              {headerLabel}
            </span>
          </div>
          <div className="flex items-center gap-1">
            {question.category && (
              <span className="text-xs px-2 py-1 rounded-full bg-gold/10 text-gold font-medium">
                {categoryLabel(mode, question.category)}
              </span>
            )}
            <button
              onClick={() => onAddToBank?.(question)}
              className="p-1.5 rounded-lg text-muted-foreground/40 hover:text-gold hover:bg-gold/10 transition"
              title="Save to Answer Bank"
            >
              <Bookmark className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => onDelete?.(question.id)}
              className="p-1.5 rounded-lg text-muted-foreground/40 hover:text-destructive hover:bg-destructive/10 transition"
              title="Remove question"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <p className="text-lg font-medium mb-4 leading-relaxed">
          &ldquo;{question.question_text}&rdquo;
        </p>

        {(safeAnswer(question.suggested_answer) || safeAnswer(question.strongAnswer)) && (
          <div className="space-y-3">
            {safeAnswer(question.suggested_answer) && (
              <div className="glass-card rounded-xl p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Short Answer (15s)
                  </span>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(safeAnswer(question.suggested_answer))
                      setCopiedShort(true)
                      setTimeout(() => setCopiedShort(false), 2000)
                    }}
                    className="text-muted-foreground hover:text-foreground"
                  >
                    {copiedShort ? <Check className="w-3.5 h-3.5 text-green-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <p className="text-sm leading-relaxed">{safeAnswer(question.suggested_answer)}</p>
              </div>
            )}

            {safeAnswer(question.strongAnswer) && (
              <div className="glass-card rounded-xl p-4 border-gold/10">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-gold uppercase tracking-wider">
                    Strong Answer (45s)
                  </span>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(safeAnswer(question.strongAnswer))
                      setCopiedStrong(true)
                      setTimeout(() => setCopiedStrong(false), 2000)
                    }}
                    className="text-muted-foreground hover:text-foreground"
                  >
                    {copiedStrong ? <Check className="w-3.5 h-3.5 text-green-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <p className="text-sm leading-relaxed">{safeAnswer(question.strongAnswer)}</p>
              </div>
            )}

            {question.followUpQuestion && (
              <div className="glass-card rounded-xl p-3 border-gold/5">
                <div className="flex items-center gap-2 mb-1">
                  <MessageSquare className="w-3 h-3 text-gold" />
                  <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">
                    Follow-up to ask
                  </span>
                </div>
                <p className="text-xs text-muted-foreground/90 leading-relaxed">{question.followUpQuestion}</p>
              </div>
            )}

            {question.redFlags.length > 0 && (
              <div className="glass-card rounded-xl p-3 border-destructive/20">
                <div className="flex items-center gap-2 mb-1">
                  <AlertTriangle className="w-3 h-3 text-destructive" />
                  <span className="text-[10px] font-medium text-destructive uppercase tracking-wider">
                    Red Flags to Avoid
                  </span>
                </div>
                <div className="space-y-1">
                  {question.redFlags.map((flag, i) => (
                    <div key={i} className="flex items-start gap-2 text-xs text-destructive/80">
                      <span className="w-1 h-1 rounded-full bg-destructive mt-1.5 flex-shrink-0" />
                      <span>{flag}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {question.evidence.length > 0 && (
              <div className="glass-card rounded-xl p-4 border-gold/5">
                <div className="flex items-center gap-2 mb-2">
                  <FileText className="w-3.5 h-3.5 text-gold" />
                  <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Evidence
                  </span>
                </div>
                <div className="space-y-2">
                  {question.evidence.map((ev, i) => (
                    <div key={i} className="flex items-start gap-2 text-xs text-muted-foreground">
                      <span className="w-1.5 h-1.5 rounded-full bg-gold mt-1 flex-shrink-0" />
                      <span>{safeAnswer(typeof ev === 'string' ? ev : (ev as EvidenceItem).content)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {question.risk_level && (
          <div className={`mt-3 px-3 py-2 rounded-xl border text-xs font-medium ${riskStyles[question.risk_level]}`}>
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>
                {question.risk_level === 'high'
                  ? 'High risk: This question needs a strong answer'
                  : question.risk_level === 'medium'
                  ? 'Medium risk: Prepare your evidence'
                  : 'Low risk: Standard question'}
              </span>
            </div>
          </div>
        )}
      </div>
    </motion.div>
  )
}

function TranscriptView({ text }: { text: string }) {
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [text])

  return (
    <div className="glass-card rounded-2xl p-4 h-64 overflow-y-auto">
      <div className="flex items-center gap-2 mb-3">
        <MessageSquare className="w-3.5 h-3.5 text-gold" />
        <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
          Live Transcript
        </span>
      </div>
      {text ? (
        <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-wrap">{text}</p>
      ) : (
        <p className="text-sm text-muted-foreground/40 italic">Waiting for audio...</p>
      )}
      <div ref={bottomRef} />
    </div>
  )
}

function LiveAnswerPopup({ question, onClose }: { question: CallQuestion; onClose: () => void }) {
  const [copiedShort, setCopiedShort] = useState(false)
  const [copiedStrong, setCopiedStrong] = useState(false)

  return (
    <motion.div
      initial={{ opacity: 0, y: 50, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 20, scale: 0.95 }}
      className="fixed bottom-6 right-6 z-50 w-96 max-w-[calc(100vw-2rem)]"
    >
      <div className="glass-card rounded-2xl border-gold/30 shadow-2xl shadow-gold/10 overflow-hidden">
        <div className="bg-gradient-to-r from-gold/20 to-amber-500/10 px-5 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-gold" />
            <span className="text-xs font-bold text-gold uppercase tracking-wider">Answer Ready</span>
          </div>
          <button onClick={onClose} className="text-muted-foreground/50 hover:text-foreground p-1">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="p-5 max-h-[60vh] overflow-y-auto space-y-3">
          <p className="text-sm font-medium leading-relaxed">&ldquo;{question.question_text}&rdquo;</p>

          {safeAnswer(question.suggested_answer) && (
            <div className="glass-card rounded-xl p-3">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">Quick</span>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(safeAnswer(question.suggested_answer))
                    setCopiedShort(true)
                    setTimeout(() => setCopiedShort(false), 2000)
                  }}
                  className="text-muted-foreground hover:text-foreground"
                >
                  {copiedShort ? <Check className="w-3 h-3 text-green-400" /> : <Copy className="w-3 h-3" />}
                </button>
              </div>
              <p className="text-xs leading-relaxed">{safeAnswer(question.suggested_answer)}</p>
            </div>
          )}

          {safeAnswer(question.strongAnswer) && (
            <div className="glass-card rounded-xl p-3 border-gold/10">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[10px] font-medium text-gold uppercase tracking-wider">Detailed</span>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(safeAnswer(question.strongAnswer))
                    setCopiedStrong(true)
                    setTimeout(() => setCopiedStrong(false), 2000)
                  }}
                  className="text-muted-foreground hover:text-foreground"
                >
                  {copiedStrong ? <Check className="w-3 h-3 text-green-400" /> : <Copy className="w-3 h-3" />}
                </button>
              </div>
              <p className="text-xs leading-relaxed">{safeAnswer(question.strongAnswer)}</p>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  )
}

export default function CallPage() {
  const { user, session } = useAuth()
  const {
    questions, transcript, investorTranscript, conversationTimeline, callId, investorName, investorFirm,
    mode: modeId, businessName, businessType, previewUrl, coveredObjectives, nextMove,
    clientId, coach, mirrorTerms, setClientId, setCoach,
    addQuestion, removeQuestion, clearQuestions, addTranscript, addInvestorTranscript, addConversationEntry, clearTranscript, setLive,
    setCallId, setInvestorName, setInvestorFirm, reset,
    setMode, setBusinessName, setBusinessType, setPreviewUrl, setCoveredObjectives,
  } = useCallStore()
  const mode: MeetingMode = getMode(modeId)
  const isSales = mode.recapType !== 'investor'
  const [phase, setPhase] = useState<'idle' | 'live' | 'manual'>('idle')
  const [manualInput, setManualInput] = useState('')
  const [isProcessing, setIsProcessing] = useState(false)
  const [error, setError] = useState('')
  const [startTime, setStartTime] = useState<number | null>(null)
  const [callDuration, setCallDuration] = useState<number | null>(null)
  const [showAfterCall, setShowAfterCall] = useState(false)
  const [popupQuestion, setPopupQuestion] = useState<CallQuestion | null>(null)
  const [coachLoading, setCoachLoading] = useState(false)
  const [manualSpeaker, setManualSpeaker] = useState<'cliente' | 'fran'>('cliente')
  const [catalog] = useState<Solution[]>(() => loadSolutions())
  const clients = useClientStore((s) => s.clients)
  const updateClient = useClientStore((s) => s.update)
  const addClientVocabulary = useClientStore((s) => s.addVocabulary)
  const coachBusyRef = useRef(false)
  /** something was said while the coach was busy: run once more when it finishes */
  const coachPendingRef = useRef(false)
  const [answering, setAnswering] = useState(0)
  const lastCoachLenRef = useRef(0)
  const sttFallbackRef = useRef(false)
  const lastSttErrorRef = useRef(0)
  /** auth headers captured when the call row was opened, for the keepalive close on page exit */
  const callHeadersRef = useRef<Record<string, string> | null>(null)
  const phaseRef = useRef(phase)
  phaseRef.current = phase
  const startTimeRef = useRef(startTime)
  startTimeRef.current = startTime
  const selectedClient = clients.find((c) => c.id === clientId)

  const speechRec = useSpeechRecognition()
  const deepgramCap = useDeepgramCapture()
  const tabAudio = useDualAudioCapture()

  const quickSearchRef = useRef(handleQuickSearch)
  quickSearchRef.current = handleQuickSearch
  const quickSearchBusyRef = useRef(false)

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key === 'g') {
        e.preventDefault()
        quickSearchRef.current()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  // While live, one coach tick keeps phase, checkpoints, 3D, questions and mirroring fresh.
  useEffect(() => {
    if (phase === 'idle' || !isSales) return
    const id = setInterval(() => {
      void refreshCoach()
    }, 20000)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, isSales, modeId])

  async function getRequestHeaders(): Promise<Record<string, string>> {
    const session = await supabase.auth.getSession()
    return llmHeaders({
      'x-user-id': user?.id || '',
      ...(session.data.session?.access_token
        ? { Authorization: `Bearer ${session.data.session.access_token}` }
        : {}),
    })
  }

  function handleSelectClient(id: string | null) {
    setClientId(id)
    const c = id ? useClientStore.getState().clients.find((x) => x.id === id) : undefined
    if (c) {
      setBusinessName(c.name)
      setBusinessType(c.sector)
      if (c.web) setPreviewUrl(c.web)
      // a client whose 3D are already clear goes straight to the proposal call
      if (c.stage === 'propuesta' || threeDReady(c.threeD)) setMode('cierre')
    }
  }

  /** Fran's share of spoken words, when both sides are captured separately (tab audio). */
  function franTalkPct(): number | null {
    const tl = useCallStore.getState().conversationTimeline
    let fran = 0
    let client = 0
    for (const e of tl) {
      const words = e.text.split(/\s+/).filter(Boolean).length
      if (e.speaker === 'founder') fran += words
      else client += words
    }
    if (!client || fran + client < 30) return null
    return Math.round((fran / (fran + client)) * 100)
  }

  async function startLive(name = businessName) {
    if (!user) {
      setError('Tienes que iniciar sesión para empezar una reunión')
      return
    }

    if (!name.trim()) {
      setError('Indica el nombre del negocio o cliente')
      return
    }

    try {
      // Deepgram (Spanish) is the primary STT. The browser recognizer is only a fallback when
      // Deepgram isn't configured, so the transcript never gets the same words twice.
      sttFallbackRef.current = false
      await deepgramCap.start(
        (result) => {
          addTranscript(result.text + ' ')
          addConversationEntry({ speaker: 'founder' as const, text: result.text, timestamp: nowMs() })
          void detectQuestion(result.text)
        },
        (error) => {
          if (sttFallbackRef.current) return
          if (/not configured|401|403|Invalid credentials/i.test(error)) {
            sttFallbackRef.current = true
            deepgramCap.stop()
            try {
              speechRec.start(undefined, (phrase) => {
                const text = phrase.trim()
                if (!text) return
                addTranscript(text + ' ')
                addConversationEntry({ speaker: 'founder' as const, text, timestamp: nowMs() })
                void detectQuestion(text)
              })
              toast.message('Deepgram no está configurado: uso el reconocimiento de voz del navegador.')
            } catch {
              toast.error('No hay reconocimiento de voz disponible. Usa el modo manual.')
            }
            return
          }
          // don't spam: at most one STT error toast every 30s
          if (nowMs() - lastSttErrorRef.current > 30000) {
            lastSttErrorRef.current = nowMs()
            toast.error(error)
          }
        },
      )
      // Only now (mic is live) does the meeting exist: no orphan "live" rows when the mic is blocked.
      await openCallRecord(name)
      setPhase('live')
      setLive(true)
      setShowAfterCall(false)
      setCallDuration(null)
      setStartTime(nowMs())
      clearTranscript()
      setError('')
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err)
      setError(
        /microphone|NotAllowed|Permission|denied|NotFound/i.test(msg)
          ? 'No hay acceso al micrófono. Permítelo en el navegador, o usa el modo manual y escribe lo que dice el cliente.'
          : msg,
      )
    }
  }

  /** Creates the call row (live meeting or typed one) and remembers how to close it. */
  async function openCallRecord(name: string) {
    if (!user) return
    // keep investor_* fields populated for back-compat (recap header, calls table)
    setInvestorName(name)
    setInvestorFirm(businessType)
    try {
      const headers = await getRequestHeaders()
      const res = await fetch('/api/calls', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          user_id: user.id,
          investor_name: name,
          investor_firm: businessType,
          meeting_type: modeId,
          business_name: name,
          business_type: businessType,
          preview_url: previewUrl,
        }),
      })
      const data = await res.json()
      if (data.call?.id) {
        setCallId(data.call.id)
        callHeadersRef.current = headers
      }
    } catch {
      toast.error('No se pudo guardar la reunión en el historial')
    }
  }

  async function startManual() {
    clearTranscript()
    setShowAfterCall(false)
    setCallDuration(null)
    setStartTime(nowMs())
    setPhase('manual')
    setError('')
    await openCallRecord(businessName.trim() || selectedClient?.name || 'Reunión')
  }

  /** What gets stored: who said what when we know it, else the raw transcript. */
  function savedTranscript(): string {
    const s = useCallStore.getState()
    if (s.conversationTimeline.length) {
      return s.conversationTimeline
        .map((e) => `${e.speaker === 'founder' ? 'Fran' : 'Cliente'}: ${e.text}`)
        .join('\n')
    }
    return s.transcript
  }

  // Leaving the page mid-meeting closes the row instead of leaving it "live" forever.
  useEffect(() => {
    function closeOnExit() {
      const id = useCallStore.getState().callId
      if (!id || phaseRef.current === 'idle' || !callHeadersRef.current) return
      const started = startTimeRef.current
      void fetch(`/api/calls/${id}`, {
        method: 'PATCH',
        headers: callHeadersRef.current,
        keepalive: true,
        body: JSON.stringify({
          status: 'completed',
          transcript: savedTranscript().slice(-60000),
          duration_seconds: started ? Math.floor((nowMs() - started) / 1000) : undefined,
        }),
      }).catch(() => {})
      callHeadersRef.current = null
    }
    window.addEventListener('pagehide', closeOnExit)
    return () => {
      window.removeEventListener('pagehide', closeOnExit)
      closeOnExit()
    }
  }, [])

  function handleTabTranscribed(text: string) {
    addInvestorTranscript(text)
    addConversationEntry({ speaker: 'investor', text, timestamp: nowMs() })
    void detectQuestion(text)
  }

  async function startTabCapture() {
    tabAudio.startTabCapture(handleTabTranscribed)
  }

  async function stopLive() {
    speechRec.stop()
    deepgramCap.stop()
    tabAudio.stopTabCapture()

    const duration = startTime ? Math.floor((nowMs() - startTime) / 1000) : null

    if (callId) {
      try {
        await fetch(`/api/calls/${callId}`, {
          method: 'PATCH',
          headers: await getRequestHeaders(),
          body: JSON.stringify({
            status: 'completed',
            transcript: savedTranscript(),
            duration_seconds: duration ?? undefined,
            objectives: useCallStore.getState().coveredObjectives,
          }),
        })
        callHeadersRef.current = null

      } catch {
        toast.error('La reunión no se guardó completa en el historial')
      }
    }

    // Persist what Liss learned into the client dossier: their words + the 3D so far.
    const state = useCallStore.getState()
    if (state.clientId) {
      if (state.mirrorTerms.length) addClientVocabulary(state.clientId, state.mirrorTerms)
      const c = useClientStore.getState().clients.find((x) => x.id === state.clientId)
      const patch: Record<string, unknown> = {}
      if (state.coach && isSales && modeId === 'validar') patch.threeD = state.coach.threeD
      if (state.coach?.solution.id) patch.recommendedSolutionId = state.coach.solution.id
      if (c && c.stage === 'nuevo') patch.stage = 'cualificacion'
      if (Object.keys(patch).length) updateClient(state.clientId, patch)
    }

    setCallDuration(duration)
    setPhase('idle')
    setLive(false)
    setShowAfterCall(true)
  }

  function conversationText(): string {
    const tl = useCallStore.getState().conversationTimeline
    if (tl.length) return tl.map((e) => `${e.speaker === 'founder' ? 'Fran' : 'Cliente'}: ${e.text}`).join('\n')
    return useCallStore.getState().transcript
  }

  async function refreshCoach(force = false) {
    if (!isSales) return
    const text = conversationText()
    if (!text.trim()) return
    // skip if nothing new was said, and never overlap (a local model may take a few seconds)
    if (!force && text.length === lastCoachLenRef.current) return
    if (coachBusyRef.current) {
      coachPendingRef.current = true
      return
    }
    coachBusyRef.current = true
    setCoachLoading(true)
    lastCoachLenRef.current = text.length
    try {
      const measured = franTalkPct()
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: await getRequestHeaders(),
        body: JSON.stringify({
          action: 'coach',
          mode: modeId,
          transcript: text,
          franTalkPct: measured,
          covered: useCallStore.getState().coveredObjectives,
          minutes: startTime ? Math.floor((nowMs() - startTime) / 60000) : 0,
          ctx: salesContextPayload(useCallStore.getState().clientId),
        }),
      })
      if (!res.ok) return
      const data = await res.json()
      if (data.empty) return
      if (Array.isArray(data.covered)) {
        // checkpoints only ever get ticked, never un-ticked, during a call
        const prev = useCallStore.getState().coveredObjectives
        setCoveredObjectives(Array.from(new Set([...prev, ...data.covered])))
      }
      setCoach({
        phase: (data.phase as CallPhaseId) || null,
        threeD: data.threeD || emptyThreeD(),
        questions: data.questions || [],
        reinforce: data.reinforce || [],
        mirror: data.mirror || [],
        solution: data.solution || { id: '', fit: 0, why: '' },
        alert: data.alert || '',
        move: data.move || '',
        franTalk: measured ?? (typeof data.franTalk === 'number' ? data.franTalk : null),
        updatedAt: nowMs(),
      })
    } catch {
      // keep the last coach state on network/model errors
    } finally {
      coachBusyRef.current = false
      if (coachPendingRef.current) {
        coachPendingRef.current = false
        setTimeout(() => void refreshCoach(true), 0)
      }
      setCoachLoading(false)
    }
  }

  async function detectQuestion(text: string) {
    if (!shouldConsider(text, isSales)) return

    setIsProcessing(true)
    const currentCallId = useCallStore.getState().callId
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: await getRequestHeaders(),
        body: JSON.stringify({ action: 'detect', text, mode: modeId }),
      })

      if (!res.ok) {
        const errData = await res.json().catch(() => ({ error: 'API error' }))
        toast.error(errData.error || 'Question detection failed')
        return
      }
      const data = await res.json()

      if (data.detected || data.question) {
        let preparedAnswer: Record<string, unknown> | null = null
        try {
          const session = await supabase.auth.getSession()
          const token = session.data.session?.access_token
          if (token && user?.id) {
            const matchRes = await fetch('/api/answers/match', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
                'x-user-id': user.id,
              },
              body: JSON.stringify({ question_text: data.text }),
            })
            if (matchRes.ok) {
              const matchData = await matchRes.json()
              if (matchData.match) {
                preparedAnswer = matchData.match as Record<string, unknown>
              }
            }
          }
        } catch {}

        const answerRes = await fetch('/api/chat', {
          method: 'POST',
          headers: await getRequestHeaders(),
          body: JSON.stringify({
            action: 'answer',
            ctx: salesContextPayload(useCallStore.getState().clientId),
            question: data.text,
            category: data.category,
            itemType: data.type,
            mode: modeId,
          }),
        })

        const answerData = await answerRes.json()

        const question: CallQuestion = {
          id: crypto.randomUUID(),
          call_id: currentCallId || '',
          question_text: data.text,
          category: data.category || 'otro',
          itemType: data.type || 'question',
          detected_at: new Date().toISOString(),
          suggested_answer: (preparedAnswer?.short_answer as string) || answerData.shortAnswer || '',
          strongAnswer: (preparedAnswer?.strong_answer as string) || answerData.strongAnswer || '',
          followUpQuestion: (preparedAnswer?.follow_up_question as string) || answerData.followUpQuestion || '',
          redFlags: (preparedAnswer?.red_flags as string[]) || answerData.redFlags || [],
          evidence: (answerData.keyEvidence || []).map((e: string) => ({
            source: preparedAnswer ? 'Prepared Answer' : 'Founder Brain',
            content: e,
            document_id: '',
          })),
          risk_level: (answerData.redFlags?.length || (preparedAnswer?.red_flags as string[])?.length || 0) > 2 ? 'high' : (answerData.redFlags?.length || (preparedAnswer?.red_flags as string[])?.length || 0) > 0 ? 'medium' : 'low',
        }

        addQuestion(question)
        setPopupQuestion(question)
        if (isSales) void refreshCoach(true)

        if (currentCallId) {
          try {
            await supabase.from('call_questions').insert({
              call_id: currentCallId,
              question_text: question.question_text,
              category: question.category,
              risk_level: question.risk_level,
              suggested_answer: question.suggested_answer,
              evidence: question.evidence,
              detected_at: question.detected_at,
            })
          } catch {
            toast.error('Failed to save question')
          }
        }
      }
    } catch {
      toast.error('Question detection failed')
    } finally {
      setIsProcessing(false)
    }
  }

  async function handleManualSubmit() {
    const typed = manualInput.trim()
    if (!typed) return
    // Typing never blocks: the line goes into the conversation at once and the input clears.
    setManualInput('')
    if (manualSpeaker === 'fran') {
      addTranscript(`Fran: ${typed}\n`)
      addConversationEntry({ speaker: 'founder', text: typed, timestamp: nowMs() })
      if (isSales) void refreshCoach(true)
      return
    }
    addTranscript(`Cliente: ${typed}\n`)
    addConversationEntry({ speaker: 'investor', text: typed, timestamp: nowMs() })
    if (isSales) void refreshCoach(true)
    // Only a real question from the client gets a suggested answer (in the background).
    const isQuestion = /\?|^\s*¿|^\s*(qu[eé]|cu[aá]nto|c[oó]mo|por qu[eé]|d[oó]nde|cu[aá]ndo|y si)\b/i.test(typed)
    if (isQuestion) void answerClientQuestion(questionSentences(typed))
  }

  async function answerClientQuestion(questionText: string) {
    setAnswering((n) => n + 1)
    const currentCallId = useCallStore.getState().callId
    try {
      const session = await supabase.auth.getSession()
      const token = session.data.session?.access_token
      let preparedAnswer: Record<string, unknown> | null = null
      if (token && user?.id) {
        const matchRes = await fetch('/api/answers/match', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, 'x-user-id': user.id },
          body: JSON.stringify({ question_text: questionText }),
        })
        if (matchRes.ok) {
          const matchData = await matchRes.json()
          if (matchData.match && matchData.score >= 0.2) preparedAnswer = matchData.match
        }
      }

      let question: CallQuestion
      if (preparedAnswer) {
        question = {
          id: crypto.randomUUID(),
          call_id: currentCallId || '',
          question_text: questionText,
          category: (preparedAnswer.category as QuestionCategory) || 'otro',
          detected_at: new Date().toISOString(),
          suggested_answer: (preparedAnswer.short_answer as string) || '',
          strongAnswer: (preparedAnswer.strong_answer as string) || '',
          followUpQuestion: (preparedAnswer.follow_up_question as string) || '',
          redFlags: (preparedAnswer.red_flags as string[]) || [],
          evidence: [],
          risk_level: 'low',
        }
      } else {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: await getRequestHeaders(),
          body: JSON.stringify({ action: 'answer', question: questionText, category: 'otro', mode: modeId, ctx: salesContextPayload(clientId) }),
        })
        if (!res.ok) {
          const errData = await res.json().catch(() => ({ error: 'Request failed' }))
          toast.error(errData.error || 'No se pudo preparar la respuesta')
          return
        }
        const data = await res.json()
        question = {
          id: crypto.randomUUID(),
          call_id: currentCallId || '',
          question_text: questionText,
          category: 'otro',
          detected_at: new Date().toISOString(),
          suggested_answer: data.shortAnswer || '',
          strongAnswer: data.strongAnswer || '',
          followUpQuestion: data.followUpQuestion || '',
          redFlags: data.redFlags || [],
          evidence: (data.keyEvidence || []).map((e: string) => ({ source: 'Founder Brain', content: e, document_id: '' })),
          risk_level: data.redFlags?.length > 2 ? 'high' : data.redFlags?.length > 0 ? 'medium' : 'low',
        }
      }
      addQuestion(question)
    } catch {
      toast.error('No se pudo preparar la respuesta')
    } finally {
      setAnswering((n) => Math.max(0, n - 1))
    }
  }

  async function handleQuickSearch() {
    if (quickSearchBusyRef.current) {
      toast.error('Still processing previous question')
      return
    }
    if (isProcessing) return

    let searchText = ''
    try {
      const now = Date.now()
      const recent = conversationTimeline.filter(e => now - e.timestamp <= 15000)
      searchText = recent.map(e => e.text).join(' ').trim()
      if (!searchText) {
        const words = (transcript || '').split(/\s+/).filter(Boolean)
        searchText = words.slice(-30).join(' ')
      }
    } catch {
      toast.error('Could not read recent transcript')
      return
    }

    if (!searchText) {
      toast.error('No recent transcript to capture yet — say something first')
      return
    }

    setIsProcessing(true)
    quickSearchBusyRef.current = true
    const currentCallId = useCallStore.getState().callId

    try {
      let preparedAnswer: Record<string, unknown> | null = null
      const session = await supabase.auth.getSession()
      const token = session.data.session?.access_token
      if (token && user?.id) {
        const matchRes = await fetch('/api/answers/match', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            'x-user-id': user.id,
          },
          body: JSON.stringify({ question_text: searchText }),
        })
        if (matchRes.ok) {
          const matchData = await matchRes.json()
          if (matchData.match && matchData.score >= 0.2) {
            preparedAnswer = matchData.match
          }
        }
      }

      let question: CallQuestion

      if (preparedAnswer) {
        question = {
          id: crypto.randomUUID(),
          call_id: currentCallId || '',
          question_text: searchText,
          category: (preparedAnswer.category as QuestionCategory) || 'otro',
          detected_at: new Date().toISOString(),
          suggested_answer: (preparedAnswer.short_answer as string) || '',
          strongAnswer: (preparedAnswer.strong_answer as string) || '',
          followUpQuestion: (preparedAnswer.follow_up_question as string) || '',
          redFlags: (preparedAnswer.red_flags as string[]) || [],
          evidence: [],
          risk_level: 'low',
        }
      } else {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: await getRequestHeaders(),
          body: JSON.stringify({ action: 'answer', question: searchText, category: 'otro', mode: modeId, ctx: salesContextPayload(clientId) }),
        })

        if (!res.ok) {
          toast.error('Quick search failed')
          return
        }

        const data = await res.json()

        question = {
          id: crypto.randomUUID(),
          call_id: currentCallId || '',
          question_text: searchText,
          category: 'otro',
          detected_at: new Date().toISOString(),
          suggested_answer: data.shortAnswer || '',
          strongAnswer: data.strongAnswer || '',
          followUpQuestion: data.followUpQuestion || '',
          redFlags: data.redFlags || [],
          evidence: (data.keyEvidence || []).map((e: string) => ({
            source: 'Founder Brain',
            content: e,
            document_id: '',
          })),
          risk_level: data.redFlags?.length > 2 ? 'high' : data.redFlags?.length > 0 ? 'medium' : 'low',
        }
      }

      addQuestion(question)
      setPopupQuestion(question)
      toast.success('Answer ready')
    } catch {
      toast.error('Quick search failed')
    } finally {
      setIsProcessing(false)
      quickSearchBusyRef.current = false
    }
  }

  function handleDeleteQuestion(id: string) {
    removeQuestion(id)
    setPopupQuestion(prev => (prev?.id === id ? null : prev))
    toast.success('Question removed')
  }

  async function handleAddToBank(q: CallQuestion) {
    try {
      const session = await supabase.auth.getSession()
      const token = session.data.session?.access_token
      if (!token || !user?.id) {
        toast.error('Sign in required to save')
        return
      }
      const res = await fetch('/api/answers', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'x-user-id': user.id,
        },
        body: JSON.stringify({
          question: q.question_text,
          category: q.category || 'other',
          short_answer: q.suggested_answer || '',
          strong_answer: q.strongAnswer || '',
          follow_up_question: q.followUpQuestion || '',
          red_flags: q.redFlags || [],
        }),
      })
      if (res.ok) {
        toast.success('Saved to Answer Bank')
      } else {
        const errData = await res.json().catch(() => ({}))
        toast.error((errData as Record<string, unknown>).error as string || 'Failed to save')
      }
    } catch {
      toast.error('Failed to save to Answer Bank')
    }
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Reunión en directo</h1>
          <p className="text-muted-foreground text-sm mt-1">
            Liss te escucha y te da la respuesta o la réplica en tiempo real
          </p>
        </div>
        <div className="flex items-center gap-3">
          {questions.length > 0 && !showAfterCall && (
            <button
              onClick={clearQuestions}
              className="text-xs text-muted-foreground/50 hover:text-destructive transition flex items-center gap-1.5"
              title="Vaciar"
            >
              <Trash2 className="w-3 h-3" />
              Vaciar ({questions.length})
            </button>
          )}
          {(phase === 'live' || (phase === 'manual' && conversationTimeline.length > 0)) && (
            <button
              onClick={stopLive}
              className="bg-destructive text-white font-semibold px-5 py-2.5 rounded-xl hover:opacity-90 transition flex items-center gap-2 text-sm"
            >
              <Square className="w-4 h-4" />
              Terminar
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm">
          {error}
        </div>
      )}

      {businessName && phase === 'live' && (
        <div className="glass-card rounded-xl px-4 py-2.5 border-gold/10 flex items-center gap-2">
          <User className="w-3.5 h-3.5 text-gold" />
          <span className="text-xs text-muted-foreground">
            Reunión ({mode.label}) con <span className="text-foreground font-medium">{businessName}</span>
            {businessType && <> &middot; {businessType}</>}
          </span>
        </div>
      )}

      {phase === 'idle' && !showAfterCall && (
        <ModeSelector
          mode={modeId}
          onModeChange={setMode}
          businessName={businessName}
          onBusinessName={setBusinessName}
          businessType={businessType}
          onBusinessType={setBusinessType}
          previewUrl={previewUrl}
          onPreviewUrl={setPreviewUrl}
          onStart={() => { setStartTime(null); void startLive() }}
          onManual={() => { void startManual() }}
          clients={clients}
          clientId={clientId}
          onClient={handleSelectClient}
        />
      )}

      {!(phase === 'idle' && !showAfterCall) && (
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          {(phase === 'live' || phase === 'manual') && isSales && (
            <div className="space-y-4">
              <PhaseRail mode={mode} phase={coach?.phase ?? null} covered={coveredObjectives} />
              <CoachAlert alert={coach?.alert || ''} />
              {modeId === 'validar' && coach && threeDReady(coach.threeD) && (
                <div className="rounded-2xl px-4 py-3 border border-green-500/30 bg-green-500/[0.06] text-sm">
                  <span className="font-semibold text-green-400">Tiene las 3D.</span>{' '}
                  Recapitula A → B, pregunta el presupuesto y agenda la llamada de propuesta con todos los decisores.
                </div>
              )}
              <CoachQuestions questions={coach?.questions || []} isProposal={modeId === 'cierre'} loading={coachLoading} />
              {modeId !== 'brief' && <ThreeDPanel threeD={coach?.threeD || selectedClient?.threeD || emptyThreeD()} />}
            </div>
          )}
          <AnimatePresence mode="popLayout">
            {showAfterCall && questions.length === 0 && !transcript.trim() && conversationTimeline.length === 0 && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="glass-card rounded-2xl p-12 text-center"
              >
                <Sparkles className="w-10 h-10 text-muted-foreground/30 mx-auto mb-3" />
                <p className="text-muted-foreground text-sm mb-4">No se detectó nada en esta reunión.</p>
                <button
                  onClick={() => { reset(); setShowAfterCall(false); setCallDuration(null); setPhase('idle') }}
                  className="gold-gradient text-primary-foreground font-semibold px-5 py-2.5 rounded-xl text-sm"
                >
                  Nueva reunión
                </button>
              </motion.div>
            )}
            {!showAfterCall && questions.length === 0 && !((phase === 'live' || phase === 'manual') && isSales) && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="glass-card rounded-2xl p-12 text-center"
              >
                <Sparkles className="w-10 h-10 text-muted-foreground/30 mx-auto mb-3" />
                <p className="text-muted-foreground text-sm">
                  {phase === 'live'
                    ? 'Escuchando… Liss detectará preguntas, objeciones y señales de compra.'
                    : 'Escribe lo que dijo el cliente para obtener respuesta.'}
                </p>
                {isProcessing && (
                  <div className="flex items-center justify-center gap-2 mt-4">
                    <div className="w-4 h-4 border-2 border-gold border-t-transparent rounded-full animate-spin" />
                    <span className="text-xs text-muted-foreground">Analyzing...</span>
                    <span className="text-[10px] text-muted-foreground/40">Ctrl+G quick search</span>
                  </div>
                )}
              </motion.div>
            )}
            {!showAfterCall && [...questions].reverse().map((q) => (
              <QuestionCard key={q.id} question={q} mode={mode} onDelete={handleDeleteQuestion} onAddToBank={handleAddToBank} />
            ))}
          </AnimatePresence>

          {showAfterCall && (questions.length > 0 || transcript.trim() !== '' || conversationTimeline.length > 0) && (
            <AfterCallPanel
              questions={questions}
              transcript={transcript}
              callId={callId || ''}
              investorName={businessName || investorName || 'Cliente'}
              investorFirm={businessType || investorFirm}
              durationSeconds={callDuration}
              conversationTimeline={conversationTimeline}
              mode={modeId}
              clientId={clientId}
              onClose={() => { reset(); setShowAfterCall(false); setCallDuration(null); setPhase('idle') }}
            />
          )}

          {showAfterCall && (
            <button
              onClick={() => { reset(); setShowAfterCall(false); setCallDuration(null); setPhase('idle') }}
              className="w-full glass-card text-sm py-3 rounded-xl hover:bg-white/[0.04] transition"
            >
              Nueva reunión
            </button>
          )}
        </div>

        <div className="space-y-4">
          {phase === 'live' && (
            <>
              {isSales && (
                <TalkMeter
                  franPct={coach?.franTalk ?? null}
                  target={mode.franTalkTarget ?? 20}
                  estimated={!tabAudio.isCapturingTab}
                />
              )}
              {isSales && <NextMoveCard move={coach?.move || nextMove} />}
              {isSales && <ObjectiveTracker mode={mode} covered={coveredObjectives} />}
              {isSales && modeId !== 'brief' && (
                <MirrorPanel terms={[...mirrorTerms, ...(selectedClient?.vocabulary || [])].filter((t, i, a) => a.indexOf(t) === i)} emphasize={modeId === 'cierre' || coach?.phase === 'f4'} />
              )}
              {isSales && modeId !== 'brief' && <SolutionMatch match={coach?.solution || (selectedClient?.recommendedSolutionId ? { id: selectedClient.recommendedSolutionId, fit: 0, why: '' } : null)} catalog={catalog} />}
              {isSales && <ReinforceCard items={coach?.reinforce || []} />}
              {isSales && selectedClient?.prep && <PrepCheatSheet client={selectedClient} compact />}

              <div className="flex items-center gap-2 glass-card rounded-xl px-4 py-3">
                <div className={`w-2 h-2 rounded-full ${deepgramCap.isRecording ? 'bg-green-400 animate-pulse' : 'bg-muted-foreground/30'}`} />
                <span className="text-xs text-muted-foreground">
                  {deepgramCap.isRecording ? 'Micro activo' : 'Micro apagado'}
                </span>
              </div>

              {!tabAudio.isCapturingTab && (
                <button
                  onClick={startTabCapture}
                  className="w-full glass-card text-sm px-4 py-2.5 rounded-xl hover:bg-white/[0.04] transition flex items-center justify-center gap-2"
                >
                  <Monitor className="w-4 h-4 text-gold" />
                  Capturar audio de pestaña (oír al cliente)
                </button>
              )}

              {tabAudio.isCapturingTab && (
                <div className="flex items-center gap-2 glass-card rounded-xl px-4 py-3 border-green-500/20">
                  <RadioTower className="w-3.5 h-3.5 text-green-400" />
                  <span className="text-xs text-muted-foreground">
                    Audio de pestaña activo
                    {tabAudio.tabAudioLevel > 0.1 && <span className="ml-1 text-green-400/80">(audio detectado)</span>}
                  </span>
                </div>
              )}

              {tabAudio.error && (
                <div className="p-2 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-xs">
                  {tabAudio.error}
                </div>
              )}

              {investorTranscript && (
                <div className="glass-card rounded-2xl p-4 h-40 overflow-y-auto border-gold/5">
                  <div className="flex items-center gap-2 mb-2">
                    <Radio className="w-3 h-3 text-gold" />
                    <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">Cliente (pestaña)</span>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed whitespace-pre-wrap">{investorTranscript}</p>
                </div>
              )}

              <TranscriptView text={transcript} />
            </>
          )}

          {phase === 'manual' && (
            <div className="glass-card rounded-2xl p-4 space-y-3">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-3.5 h-3.5 text-gold" />
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Apunta la conversación
                </span>
              </div>
              <div className="flex gap-1.5">
                {([['cliente', 'Dijo el cliente'], ['fran', 'Dije yo']] as const).map(([id, label]) => (
                  <button key={id} onClick={() => setManualSpeaker(id)}
                    className={`flex-1 text-xs py-1.5 rounded-lg border transition ${manualSpeaker === id ? 'border-gold/50 text-gold bg-gold/5' : 'border-border text-muted-foreground'}`}>
                    {label}
                  </button>
                ))}
              </div>
              <textarea
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder={manualSpeaker === 'cliente' ? 'Lo que dijo el cliente, con sus palabras…' : 'Lo que le dijiste o preguntaste…'}
                className="w-full bg-white/5 border border-border rounded-xl p-3 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-gold/50 resize-none h-24"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    handleManualSubmit()
                  }
                }}
              />
              <button
                onClick={handleManualSubmit}
                disabled={!manualInput.trim()}
                className="w-full gold-gradient text-primary-foreground font-semibold py-2.5 rounded-xl hover:opacity-90 transition flex items-center justify-center gap-2 text-sm disabled:opacity-50"
              >
                Añadir <Send className="w-3.5 h-3.5" />
              </button>
              {answering > 0 && (
                <p className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                  <span className="w-3 h-3 border-2 border-gold/30 border-t-gold rounded-full animate-spin" />
                  Preparando la respuesta a su pregunta…
                </p>
              )}
              <button
                onClick={() => void startLive()}
                className="text-xs text-gold hover:text-gold-light transition w-full text-center"
              >
                Cambiar a directo &rarr;
              </button>
            </div>
          )}

          {(phase === 'idle' && !showAfterCall) && (
            <div className="glass-card rounded-2xl p-4">
              <div className="flex items-center gap-2 mb-3">
                <Sparkles className="w-3.5 h-3.5 text-gold" />
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Quick Tips
                </span>
              </div>
              <ul className="space-y-2 text-xs text-muted-foreground">
                <li className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-gold mt-1 flex-shrink-0" />
                  Speak clearly and at normal pace
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-gold mt-1 flex-shrink-0" />
                  Liss detects questions and shows answers automatically
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-gold mt-1 flex-shrink-0" />
                  Press <kbd className="px-1 py-0.5 rounded bg-white/10 text-[10px] font-mono">Ctrl+G</kbd> to instantly search recent transcript
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-gold mt-1 flex-shrink-0" />
                  Click copy to quickly use suggested answers
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-gold mt-1 flex-shrink-0" />
                  Evidence is pulled from your uploaded documents
                </li>
              </ul>
            </div>
          )}
        </div>
      </div>
      )}

      <AnimatePresence>
        {popupQuestion && (
          <LiveAnswerPopup
            question={popupQuestion}
            onClose={() => setPopupQuestion(null)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}
