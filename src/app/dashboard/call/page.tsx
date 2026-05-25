'use client'

import { useState, useRef, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Mic, Square, Sparkles, AlertTriangle, Copy, Check,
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
import type { CallQuestion, AnswerBankItem, QuestionCategory } from '@/types'
import { toast } from 'sonner'

interface EvidenceItem {
  source: string
  content: string
  document_id: string
}

function nowMs() {
  return new Date().getTime()
}

function safeAnswer(value: unknown): string {
  if (typeof value === 'string') return value
  if (value === null || value === undefined) return ''
  return String(value)
}

function QuestionCard({ question, onDelete, onAddToBank }: { question: CallQuestion; onDelete?: (id: string) => void; onAddToBank?: (q: CallQuestion) => void }) {
  const [copiedShort, setCopiedShort] = useState(false)
  const [copiedStrong, setCopiedStrong] = useState(false)

  const categoryLabels: Record<string, string> = {
    defensibility: 'Defensibility',
    traction: 'Traction',
    team: 'Team',
    market: 'Market',
    product: 'Product',
    financials: 'Financials',
    competition: 'Competition',
    business_model: 'Business Model',
    fundraising: 'Fundraising',
    other: 'Other',
  }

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
            <div className="w-2 h-2 rounded-full bg-gold animate-pulse" />
            <span className="text-xs font-medium text-gold uppercase tracking-wider">
              Question Detected
            </span>
          </div>
          <div className="flex items-center gap-1">
            {question.category && (
              <span className="text-xs px-2 py-1 rounded-full bg-gold/10 text-gold font-medium">
                {categoryLabels[question.category] || question.category}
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

            {question.strongAnswer && (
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
    addQuestion, removeQuestion, clearQuestions, addTranscript, addInvestorTranscript, addConversationEntry, clearTranscript, setLive,
    setCallId, setInvestorName, setInvestorFirm, reset,
  } = useCallStore()
  const [mode, setMode] = useState<'idle' | 'live' | 'manual'>('idle')
  const [manualInput, setManualInput] = useState('')
  const [isProcessing, setIsProcessing] = useState(false)
  const [error, setError] = useState('')
  const [startTime, setStartTime] = useState<number | null>(null)
  const [callDuration, setCallDuration] = useState<number | null>(null)
  const [showAfterCall, setShowAfterCall] = useState(false)
  const [showStartForm, setShowStartForm] = useState(false)
  const [formName, setFormName] = useState('')
  const [formFirm, setFormFirm] = useState('')
  const [popupQuestion, setPopupQuestion] = useState<CallQuestion | null>(null)

  const speechRec = useSpeechRecognition()
  const deepgramCap = useDeepgramCapture()
  const tabAudio = useDualAudioCapture()

  const quickSearchRef = useRef(handleQuickSearch)
  quickSearchRef.current = handleQuickSearch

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

  async function getRequestHeaders(): Promise<Record<string, string>> {
    const saved = localStorage.getItem('liss-llm-config')
    const session = await supabase.auth.getSession()
    let apiKey = ''
    let model = 'openrouter/free'
    if (saved) {
      try {
        const config = JSON.parse(saved)
        apiKey = config.apiKey || ''
        model = config.model || model
      } catch {}
    }
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'x-user-id': user?.id || '',
      'x-model': model,
      ...(session.data.session?.access_token
        ? { Authorization: `Bearer ${session.data.session.access_token}` }
        : {}),
    }
    if (apiKey) headers['x-api-key'] = apiKey
    return headers
  }

  async function startLive(name = investorName, firm = investorFirm) {
    if (!user) {
      setError('You must be signed in to start a call')
      return
    }

    if (!name) {
      setShowStartForm(true)
      return
    }

    try {
      const res = await fetch('/api/calls', {
        method: 'POST',
        headers: await getRequestHeaders(),
        body: JSON.stringify({
          user_id: user.id,
          investor_name: name,
          investor_firm: firm,
        }),
      })
      const data = await res.json()
      if (data.call?.id) {
        setCallId(data.call.id)
      }

      speechRec.start(
        (result) => {
          addTranscript(result.transcript + ' ')
        },
      )
      await deepgramCap.start(
        (result) => {
          addTranscript(result.text + ' ')
          addConversationEntry({ speaker: 'founder' as const, text: result.text, timestamp: nowMs() })
          void detectQuestion(result.text)
        },
        (error) => {
          toast.error(error)
        },
      )
      setMode('live')
      setLive(true)
      setShowAfterCall(false)
      setCallDuration(null)
      setStartTime(nowMs())
      clearTranscript()
      setError('')
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unknown error')
    }
  }

  function handleTabTranscribed(text: string) {
    addInvestorTranscript(text)
    addConversationEntry({ speaker: 'investor', text, timestamp: nowMs() })
    void detectQuestion(text)
  }

  async function startTabCapture() {
    const saved = localStorage.getItem('liss-llm-config')
    let apiKey = ''
    if (saved) {
      try { apiKey = JSON.parse(saved).apiKey || '' } catch {}
    }
    const token = session?.access_token
    const uid = user?.id
    tabAudio.startTabCapture(apiKey, handleTabTranscribed, token, uid)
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
            transcript,
            duration_seconds: duration,
          }),
        })

      } catch {
        toast.error('Call data may not have saved fully')
      }
    }

    setCallDuration(duration)
    setMode('idle')
    setLive(false)
    setShowAfterCall(true)
  }

  async function detectQuestion(text: string) {
    const qwords = ['what', 'why', 'how', 'where', 'when', 'who', 'tell', 'describe', 'explain', 'walk', 'share', 'give', 'talk']
    const lower = text.toLowerCase()
    const hasQuestionMark = text.includes('?')
    const hasQuestionWord = qwords.some(w => lower.startsWith(w) || lower.includes(` ${w} `))
    if (!hasQuestionMark && !hasQuestionWord) return

    setIsProcessing(true)
    const currentCallId = useCallStore.getState().callId
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: await getRequestHeaders(),
        body: JSON.stringify({ action: 'detect', text }),
      })

      if (!res.ok) {
        const errData = await res.json().catch(() => ({ error: 'API error' }))
        toast.error(errData.error || 'Question detection failed')
        return
      }
      const data = await res.json()

      if (data.question) {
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
            question: data.text,
            category: data.category,
          }),
        })

        const answerData = await answerRes.json()

        const question: CallQuestion = {
          id: crypto.randomUUID(),
          call_id: currentCallId || '',
          question_text: data.text,
          category: data.category || 'other',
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
    if (!manualInput.trim()) return
    setIsProcessing(true)
    addTranscript(`[You]: ${manualInput}\n`)
    const currentCallId = useCallStore.getState().callId

    try {
      const session = await supabase.auth.getSession()
      const token = session.data.session?.access_token
      let preparedAnswer: Record<string, unknown> | null = null
      if (token && user?.id) {
        const matchRes = await fetch('/api/answers/match', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            'x-user-id': user.id,
          },
          body: JSON.stringify({ question_text: manualInput }),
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
          question_text: manualInput,
          category: (preparedAnswer.category as QuestionCategory) || 'other',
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
          body: JSON.stringify({ action: 'answer', question: manualInput, category: 'other' }),
        })

        if (!res.ok) {
          const errData = await res.json().catch(() => ({ error: 'Request failed' }))
          toast.error(errData.error || 'Answer generation failed')
          return
        }

        const data = await res.json()

        question = {
          id: crypto.randomUUID(),
          call_id: currentCallId || '',
          question_text: manualInput,
          category: 'other',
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
      setManualInput('')
    } catch {
      toast.error('Answer generation failed')
    } finally {
      setIsProcessing(false)
    }
  }

  async function handleQuickSearch() {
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
          category: (preparedAnswer.category as QuestionCategory) || 'other',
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
          body: JSON.stringify({ action: 'answer', question: searchText, category: 'other' }),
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
          category: 'other',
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

  function handleStartFormSubmit() {
    setInvestorName(formName)
    setInvestorFirm(formFirm)
    setShowStartForm(false)
    setStartTime(null)
    void startLive(formName, formFirm)
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Live Call</h1>
          <p className="text-muted-foreground text-sm mt-1">
            Liss listens and gives you investor-ready answers in real time
          </p>
        </div>
        <div className="flex items-center gap-3">
          {questions.length > 0 && !showAfterCall && (
            <button
              onClick={clearQuestions}
              className="text-xs text-muted-foreground/50 hover:text-destructive transition flex items-center gap-1.5"
              title="Clear all questions"
            >
              <Trash2 className="w-3 h-3" />
              Clear ({questions.length})
            </button>
          )}
          {mode === 'idle' && !showAfterCall && (
            <>
              <button
                onClick={() => setMode('manual')}
                className="glass-card text-sm px-4 py-2.5 rounded-xl hover:bg-white/[0.04] transition flex items-center gap-2"
              >
                <MessageSquare className="w-4 h-4" />
                Manual Mode
              </button>
              <button
                onClick={() => void startLive()}
                className="gold-gradient text-primary-foreground font-semibold px-5 py-2.5 rounded-xl hover:opacity-90 transition flex items-center gap-2 text-sm gold-glow"
              >
                <Mic className="w-4 h-4" />
                Start Live
              </button>
            </>
          )}
          {mode === 'live' && (
            <button
              onClick={stopLive}
              className="bg-destructive text-white font-semibold px-5 py-2.5 rounded-xl hover:opacity-90 transition flex items-center gap-2 text-sm"
            >
              <Square className="w-4 h-4" />
              End Call
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm">
          {error}
        </div>
      )}

      {showStartForm && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-card rounded-2xl p-5 border-gold/20"
        >
          <h3 className="font-medium mb-3">Who are you meeting with?</h3>
          <div className="flex items-end gap-3">
            <div className="flex-1">
              <label className="text-xs text-muted-foreground mb-1 block">Investor Name</label>
              <input
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="e.g. Sarah from A16Z"
                className="w-full bg-white/5 border border-border rounded-xl px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-gold/50"
              />
            </div>
            <div className="flex-1">
              <label className="text-xs text-muted-foreground mb-1 block">Firm (optional)</label>
              <input
                value={formFirm}
                onChange={(e) => setFormFirm(e.target.value)}
                placeholder="e.g. A16Z"
                className="w-full bg-white/5 border border-border rounded-xl px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-gold/50"
              />
            </div>
            <button
              onClick={handleStartFormSubmit}
              disabled={!formName.trim()}
              className="gold-gradient text-primary-foreground font-semibold px-5 py-2.5 rounded-xl hover:opacity-90 transition text-sm disabled:opacity-50"
            >
              Start Call
            </button>
          </div>
        </motion.div>
      )}

      {investorName && mode === 'live' && (
        <div className="glass-card rounded-xl px-4 py-2.5 border-gold/10 flex items-center gap-2">
          <User className="w-3.5 h-3.5 text-gold" />
          <span className="text-xs text-muted-foreground">
            Call with <span className="text-foreground font-medium">{investorName}</span>
            {investorFirm && <> &middot; {investorFirm}</>}
          </span>
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          <AnimatePresence mode="popLayout">
            {showAfterCall && questions.length === 0 && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="glass-card rounded-2xl p-12 text-center"
              >
                <Sparkles className="w-10 h-10 text-muted-foreground/30 mx-auto mb-3" />
                <p className="text-muted-foreground text-sm mb-4">No questions were detected in this call.</p>
                <button
                  onClick={() => { reset(); setShowAfterCall(false); setCallDuration(null); setMode('idle') }}
                  className="gold-gradient text-primary-foreground font-semibold px-5 py-2.5 rounded-xl text-sm"
                >
                  New Call
                </button>
              </motion.div>
            )}
            {!showAfterCall && questions.length === 0 && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="glass-card rounded-2xl p-12 text-center"
              >
                <Sparkles className="w-10 h-10 text-muted-foreground/30 mx-auto mb-3" />
                <p className="text-muted-foreground text-sm">
                  {mode === 'idle'
                    ? 'Enter investor details and start a live call to begin'
                    : mode === 'live'
                    ? 'Listening for investor questions...'
                    : 'Type an investor question to get an answer'}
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
              <QuestionCard key={q.id} question={q} onDelete={handleDeleteQuestion} onAddToBank={handleAddToBank} />
            ))}
          </AnimatePresence>

          {showAfterCall && questions.length > 0 && (
            <AfterCallPanel
              questions={questions}
              transcript={transcript}
              callId={callId || ''}
              investorName={investorName || 'Investor'}
              investorFirm={investorFirm}
              durationSeconds={callDuration}
              conversationTimeline={conversationTimeline}
              onClose={() => { reset(); setShowAfterCall(false); setCallDuration(null); setMode('idle') }}
            />
          )}

          {showAfterCall && (
            <button
              onClick={() => { reset(); setShowAfterCall(false); setCallDuration(null); setMode('idle') }}
              className="w-full glass-card text-sm py-3 rounded-xl hover:bg-white/[0.04] transition"
            >
              Start New Call
            </button>
          )}
        </div>

        <div className="space-y-4">
          {mode === 'live' && (
            <>
              <div className="flex items-center gap-2 glass-card rounded-xl px-4 py-3">
                <div className={`w-2 h-2 rounded-full ${deepgramCap.isRecording ? 'bg-green-400 animate-pulse' : 'bg-muted-foreground/30'}`} />
                <span className="text-xs text-muted-foreground">
                  {deepgramCap.isRecording ? 'Deepgram active' : 'Mic off'}
                </span>
              </div>

              {!tabAudio.isCapturingTab && (
                <button
                  onClick={startTabCapture}
                  className="w-full glass-card text-sm px-4 py-2.5 rounded-xl hover:bg-white/[0.04] transition flex items-center justify-center gap-2"
                >
                  <Monitor className="w-4 h-4 text-gold" />
                  Capture Tab Audio (hears investor)
                </button>
              )}

              {tabAudio.isCapturingTab && (
                <div className="flex items-center gap-2 glass-card rounded-xl px-4 py-3 border-green-500/20">
                  <RadioTower className="w-3.5 h-3.5 text-green-400" />
                  <span className="text-xs text-muted-foreground">
                    Tab audio active
                    {tabAudio.tabAudioLevel > 0.1 && <span className="ml-1 text-green-400/80">(audio detected)</span>}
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
                    <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">Investor (tab)</span>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed whitespace-pre-wrap">{investorTranscript}</p>
                </div>
              )}

              <TranscriptView text={transcript} />
            </>
          )}

          {mode === 'manual' && (
            <div className="glass-card rounded-2xl p-4 space-y-3">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-3.5 h-3.5 text-gold" />
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Type a question
                </span>
              </div>
              <textarea
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder="Paste or type what the investor asked..."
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
                disabled={isProcessing || !manualInput.trim()}
                className="w-full gold-gradient text-primary-foreground font-semibold py-2.5 rounded-xl hover:opacity-90 transition flex items-center justify-center gap-2 text-sm disabled:opacity-50"
              >
                {isProcessing ? (
                  <>
                    <div className="w-4 h-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
                    Analyzing...
                  </>
                ) : (
                  <>
                    Get Answer <Send className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
              <button
                onClick={() => void startLive()}
                className="text-xs text-gold hover:text-gold-light transition w-full text-center"
              >
                Switch to live mode &rarr;
              </button>
            </div>
          )}

          {(mode === 'idle' && !showAfterCall) && (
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
