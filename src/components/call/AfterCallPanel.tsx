'use client'

import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  BarChart3, MessageSquare, FileText, Target, Mail,
  ClipboardList, TrendingUp, Sparkles, AlertTriangle,
  Check, Copy, Plus, Trash2, Clock, Calendar, X, Award,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import type { CallQuestion } from '@/types'
import { useAuth } from '@/components/providers'
import { getMode, type MeetingMode } from '@/lib/modes'
import { llmHeaders, salesContextPayload } from '@/lib/llmClient'
import { loadSolutions } from '@/lib/solutions'
import { normalizeThreeD, type ThreeD } from '@/lib/salesMethod'
import { useClientStore, newClient } from '@/stores/clientStore'
import { useCallStore } from '@/stores/callStore'
import { ThreeDPanel } from '@/components/call/LiveCoach'
import { toast } from 'sonner'

interface PromisedMaterial {
  id: string
  text: string
  done: boolean
}

interface ConversationEntry {
  speaker: 'founder' | 'investor'
  text: string
  timestamp: number
}

interface AfterCallPanelProps {
  questions: CallQuestion[]
  transcript: string
  callId: string
  investorName: string
  investorFirm: string
  durationSeconds: number | null
  conversationTimeline?: ConversationEntry[]
  mode?: string
  clientId?: string | null
  onClose: () => void
}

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

interface AuthUser {
  id?: string
}

function formatDuration(seconds: number | null): string {
  if (!seconds) return '—'
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m}m ${s.toString().padStart(2, '0')}s`
}

async function getLLMHeaders(user: AuthUser | null): Promise<Record<string, string>> {
  const extra: Record<string, string> = { 'x-user-id': user?.id || '' }
  const session = await supabase.auth.getSession()
  if (session.data.session?.access_token) {
    extra.Authorization = `Bearer ${session.data.session.access_token}`
  }
  return llmHeaders(extra)
}

function conversationFrom(transcript: string, timeline?: ConversationEntry[]): string {
  if (timeline && timeline.length) {
    return timeline.map((e) => `${e.speaker === 'founder' ? 'Fran' : 'Cliente'}: ${e.text}`).join('\n')
  }
  return transcript
}

// --- Mode-specific recap: the walk-away artifact (scorecard / brief / proposal) ---
interface ScorecardData { verdict?: string; reasons?: string[]; signals?: Record<string, string>; nextStep?: string }
interface BriefData { gaps?: string[]; summary?: string; [k: string]: unknown }
interface ProposalData { outcome?: string; summary?: string; openObjections?: string[]; promised?: string[]; followUpMessage?: string; crmStatus?: string; vocabulary?: string[] }
interface ThreeDData {
  threeD?: ThreeD
  verdict?: 'PROPUESTA' | 'NUTRIR' | 'DESCARTAR'
  reasons?: string[]
  situationA?: string
  situationB?: string
  solution?: { id?: string; why?: string; angle?: string }
  vocabulary?: string[]
  decisores?: string
  objections?: string[]
  nextStep?: string
  followUpMessage?: string
}

const VERDICT_STYLE: Record<string, string> = {
  PROPUESTA: 'bg-green-500/10 text-green-400 border-green-500/20',
  NUTRIR: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20',
  DESCARTAR: 'bg-red-500/10 text-red-400 border-red-500/20',
}

function RecapTab({ mode, transcript, timeline, clientId, clientName, onClose, callId }: {
  callId?: string
  mode: MeetingMode; transcript: string; timeline?: ConversationEntry[]
  clientId?: string | null; clientName: string; onClose: () => void
}) {
  const { user } = useAuth()
  const updateClient = useClientStore((s) => s.update)
  const addClient = useClientStore((s) => s.add)
  const addVocabulary = useClientStore((s) => s.addVocabulary)
  const addHistory = useClientStore((s) => s.addHistory)
  const [savedClientId, setSavedClientId] = useState<string | null>(clientId || null)

  /** Ensure there's a dossier for this client (creates one from the meeting if needed). */
  function ensureClient(): string {
    if (savedClientId) return savedClientId
    const c = newClient({ name: clientName || 'Cliente', stage: 'cualificacion' })
    addClient(c)
    setSavedClientId(c.id)
    return c.id
  }

  function saveToClient(json: { type?: string; data?: Record<string, unknown> }) {
    const d = json.data || {}
    const id = ensureClient()
    const vocab = Array.isArray(d.vocabulary) ? (d.vocabulary as string[]) : []
    if (vocab.length) addVocabulary(id, vocab)
    if (json.type === 'threed') {
      const t = d as ThreeDData
      updateClient(id, {
        threeD: normalizeThreeD(t.threeD),
        ...(t.solution?.id ? { recommendedSolutionId: t.solution.id } : {}),
        ...(t.verdict === 'DESCARTAR' ? { stage: 'perdido' as const } : {}),
      })
      addHistory(id, {
        date: new Date().toISOString(),
        mode: mode.label,
        verdict: t.verdict,
        summary: [t.situationA && `Hoy: ${t.situationA}`, t.situationB && `Quiere: ${t.situationB}`, t.nextStep && `Siguiente: ${t.nextStep}`].filter(Boolean).join(' · '),
      })
    } else if (json.type === 'proposal') {
      const p = d as ProposalData
      if (p.outcome === 'cerrado') updateClient(id, { stage: 'cliente' })
      addHistory(id, { date: new Date().toISOString(), mode: mode.label, verdict: p.outcome, summary: p.summary || '' })
    } else if (json.type === 'brief') {
      addHistory(id, { date: new Date().toISOString(), mode: mode.label, summary: String(d.summary || '') })
    }
  }

  /** 3D complete → move the client to the proposal call, prefilled. */
  function promoteToProposal() {
    const id = ensureClient()
    updateClient(id, { stage: 'propuesta' })
    const c = useClientStore.getState().clients.find((x) => x.id === id)
    onClose()
    const st = useCallStore.getState()
    st.setMode('cierre')
    st.setClientId(id)
    st.setBusinessName(c?.name || clientName)
    st.setBusinessType(c?.sector || '')
    if (c?.web) st.setPreviewUrl(c.web)
    toast.success('Lista la llamada de propuesta. Liss ya tiene sus 3D y sus palabras.')
  }
  const [loading, setLoading] = useState(false)
  const [recapType, setRecapType] = useState<string>('')
  const [data, setData] = useState<Record<string, unknown> | null>(null)
  const [copied, setCopied] = useState(false)
  const [followUp, setFollowUp] = useState('')

  async function generate() {
    setLoading(true)
    try {
      const convo = conversationFrom(transcript, timeline)
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: await getLLMHeaders(user),
        body: JSON.stringify({ action: 'recap', mode: mode.id, transcript: convo, ctx: salesContextPayload(savedClientId) }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'recap failed')
      setRecapType(json.type || mode.recapType)
      setData(json.data || {})
      if ((json.type === 'proposal' || json.type === 'threed') && json.data?.followUpMessage) setFollowUp(json.data.followUpMessage)
      saveToClient(json)
      if (callId) {
        // keep the walk-away artifact with the meeting in Historial
        void getLLMHeaders(user).then((headers) =>
          fetch(`/api/calls/${callId}`, {
            method: 'PATCH',
            headers,
            body: JSON.stringify({
              recap: { type: json.type || mode.recapType, data: json.data || {} },
              summary:
                typeof json.data?.summary === 'string'
                  ? json.data.summary
                  : json.type === 'threed'
                    ? [json.data?.verdict, json.data?.situationA].filter(Boolean).join(' · ')
                    : undefined,
            }),
          }).catch(() => {}),
        )
      }
    } catch {
      toast.error('No se pudo generar el resultado')
    }
    setLoading(false)
  }

  if (!data) {
    return (
      <div className="space-y-3">
        <p className="text-xs text-muted-foreground">
          {mode.recapType === 'scorecard' && 'Genera el recap 3D (Dolor, Dinero, Deseo), la solución que encaja y sus palabras. Se guarda en la ficha del cliente.'}
          {mode.recapType === 'brief' && 'Genera el brief con todo lo que se habló para construir la web.'}
          {mode.recapType === 'proposal' && 'Genera el resultado del cierre y el mensaje de seguimiento.'}
        </p>
        <button onClick={generate} disabled={loading}
          className="gold-gradient text-primary-foreground font-semibold px-4 py-2.5 rounded-xl text-sm flex items-center gap-2 disabled:opacity-50">
          {loading ? <><div className="w-4 h-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" /> Generando…</> : <><Sparkles className="w-4 h-4" /> Generar resultado</>}
        </button>
      </div>
    )
  }

  if (recapType === 'threed') {
    const d = data as ThreeDData
    const sol = d.solution?.id ? loadSolutions().find((x) => x.id === d.solution!.id) : undefined
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-sm font-bold ${VERDICT_STYLE[d.verdict || 'NUTRIR']}`}>
            <Award className="w-4 h-4" /> {d.verdict === 'PROPUESTA' ? 'Tiene las 3D → propuesta' : d.verdict === 'DESCARTAR' ? 'Descartar' : 'Nutrir'}
          </div>
          {d.verdict === 'PROPUESTA' && (
            <button onClick={promoteToProposal}
              className="gold-gradient text-primary-foreground font-semibold px-4 py-2 rounded-xl text-sm">
              Preparar llamada de propuesta →
            </button>
          )}
        </div>

        <ThreeDPanel threeD={normalizeThreeD(d.threeD)} />

        {(d.situationA || d.situationB) && (
          <div className="grid sm:grid-cols-2 gap-2">
            <div className="glass-card rounded-xl p-3">
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-0.5">A · Hoy</p>
              <p className="text-sm">{d.situationA || '—'}</p>
            </div>
            <div className="glass-card rounded-xl p-3 border-gold/20">
              <p className="text-[10px] text-gold uppercase tracking-wider mb-0.5">B · Lo que quiere</p>
              <p className="text-sm">{d.situationB || '—'}</p>
            </div>
          </div>
        )}

        {d.solution?.id && (
          <div className="glass-card rounded-xl p-4 border-gold/20">
            <p className="text-[10px] text-gold uppercase tracking-wider mb-1">La mejor solución alcanzable</p>
            <p className="text-sm font-semibold">{sol?.name || d.solution.id}{sol?.price ? <span className="text-muted-foreground font-normal"> · {sol.price}</span> : null}</p>
            {d.solution.why && <p className="text-xs text-muted-foreground mt-1">{d.solution.why}</p>}
            {d.solution.angle && <p className="text-sm mt-2 leading-relaxed"><span className="text-gold">Cómo presentarla:</span> {d.solution.angle}</p>}
          </div>
        )}

        {d.vocabulary && d.vocabulary.length > 0 && (
          <div>
            <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1.5">Sus palabras (para la propuesta)</p>
            <div className="flex flex-wrap gap-1.5">
              {d.vocabulary.map((v) => <span key={v} className="text-xs px-2 py-1 rounded-lg bg-white/5 border border-border/50">“{v}”</span>)}
            </div>
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-2">
          {d.decisores && (
            <div className="glass-card rounded-xl p-3">
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-0.5">Decisores</p>
              <p className="text-sm">{d.decisores}</p>
            </div>
          )}
          {d.nextStep && (
            <div className="glass-card rounded-xl p-3 border-gold/20">
              <p className="text-[10px] text-gold uppercase tracking-wider mb-0.5">Siguiente paso</p>
              <p className="text-sm">{d.nextStep}</p>
            </div>
          )}
        </div>

        {d.reasons && d.reasons.length > 0 && (
          <div className="space-y-1">
            {d.reasons.map((r, i) => (
              <div key={i} className="flex items-start gap-2 text-xs text-muted-foreground">
                <span className="w-1.5 h-1.5 rounded-full bg-gold mt-1.5 flex-shrink-0" />{r}
              </div>
            ))}
          </div>
        )}
        {d.objections && d.objections.length > 0 && (
          <div className="glass-card rounded-xl p-3 border-destructive/20">
            <p className="text-[10px] text-destructive uppercase tracking-wider mb-1">Dudas que asomaron</p>
            {d.objections.map((o, i) => <p key={i} className="text-xs text-muted-foreground">• {o}</p>)}
          </div>
        )}

        <div>
          <p className="text-[10px] text-gold uppercase tracking-wider mb-1">Mensaje de seguimiento (con sus palabras)</p>
          <textarea value={followUp} onChange={(e) => setFollowUp(e.target.value)}
            className="w-full bg-white/5 border border-border rounded-xl p-3 text-sm text-foreground focus:outline-none focus:border-gold/50 h-28 resize-none" />
          <button
            onClick={() => { navigator.clipboard.writeText(followUp); setCopied(true); setTimeout(() => setCopied(false), 2000) }}
            className="glass-card text-xs px-3 py-2 rounded-xl hover:bg-white/[0.04] flex items-center gap-1 mt-2">
            {copied ? <><Check className="w-3 h-3 text-green-400" /> Copiado</> : <><Copy className="w-3 h-3" /> Copiar mensaje</>}
          </button>
        </div>
        <p className="text-[11px] text-muted-foreground/60">Guardado en la ficha del cliente.</p>
      </div>
    )
  }

  if (recapType === 'scorecard') {
    const d = data as ScorecardData
    const verdictColor = d.verdict === 'GO' ? 'bg-green-500/10 text-green-400 border-green-500/20'
      : d.verdict === 'NO-GO' ? 'bg-red-500/10 text-red-400 border-red-500/20'
      : 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20'
    return (
      <div className="space-y-4">
        <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-sm font-bold ${verdictColor}`}>
          <Award className="w-4 h-4" /> {d.verdict || '—'}
        </div>
        {d.reasons && d.reasons.length > 0 && (
          <div className="space-y-1.5">
            {d.reasons.map((r, i) => (
              <div key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
                <span className="w-1.5 h-1.5 rounded-full bg-gold mt-1.5 flex-shrink-0" />{r}
              </div>
            ))}
          </div>
        )}
        {d.signals && (
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(d.signals).map(([k, v]) => (
              <div key={k} className="glass-card rounded-xl p-3">
                <p className="text-[10px] text-muted-foreground uppercase tracking-wider">{k}</p>
                <p className="text-sm">{v}</p>
              </div>
            ))}
          </div>
        )}
        {d.nextStep && (
          <div className="glass-card rounded-xl p-3 border-gold/20">
            <p className="text-[10px] text-gold uppercase tracking-wider mb-1">Siguiente paso</p>
            <p className="text-sm">{d.nextStep}</p>
          </div>
        )}
      </div>
    )
  }

  if (recapType === 'brief') {
    const d = data as BriefData
    const fields = mode.intakeFields || []
    const briefText = fields.map((f) => `${f.label}: ${(d[f.id] as string) || '—'}`).join('\n')
    return (
      <div className="space-y-3">
        {d.summary ? <p className="text-sm text-muted-foreground leading-relaxed">{d.summary as string}</p> : null}
        <div className="space-y-2">
          {fields.map((f) => (
            <div key={f.id} className="glass-card rounded-xl p-3">
              <p className="text-[10px] text-gold uppercase tracking-wider mb-0.5">{f.label}</p>
              <p className="text-sm text-muted-foreground">{(d[f.id] as string) || <span className="italic text-muted-foreground/40">sin dato</span>}</p>
            </div>
          ))}
        </div>
        {d.gaps && d.gaps.length > 0 && (
          <div className="glass-card rounded-xl p-3 border-yellow-500/20">
            <p className="text-[10px] text-yellow-400 uppercase tracking-wider mb-1">Falta por preguntar</p>
            {d.gaps.map((g, i) => <p key={i} className="text-xs text-muted-foreground">• {g}</p>)}
          </div>
        )}
        <button
          onClick={() => { navigator.clipboard.writeText(briefText); setCopied(true); setTimeout(() => setCopied(false), 2000) }}
          className="glass-card text-xs px-3 py-2 rounded-xl hover:bg-white/[0.04] flex items-center gap-1">
          {copied ? <><Check className="w-3 h-3 text-green-400" /> Copiado</> : <><Copy className="w-3 h-3" /> Copiar brief</>}
        </button>
      </div>
    )
  }

  // proposal
  const d = data as ProposalData
  const outcomeColor = d.outcome === 'cerrado' ? 'text-green-400' : d.outcome === 'frio' ? 'text-red-400' : 'text-yellow-400'
  return (
    <div className="space-y-3">
      {d.outcome && <p className={`text-sm font-bold uppercase tracking-wider ${outcomeColor}`}>{d.outcome}</p>}
      {d.summary && <p className="text-sm text-muted-foreground leading-relaxed">{d.summary}</p>}
      {d.openObjections && d.openObjections.length > 0 && (
        <div className="glass-card rounded-xl p-3 border-destructive/20">
          <p className="text-[10px] text-destructive uppercase tracking-wider mb-1">Objeciones abiertas</p>
          {d.openObjections.map((o, i) => <p key={i} className="text-xs text-muted-foreground">• {o}</p>)}
        </div>
      )}
      {d.promised && d.promised.length > 0 && (
        <div className="glass-card rounded-xl p-3">
          <p className="text-[10px] text-gold uppercase tracking-wider mb-1">Prometido</p>
          {d.promised.map((p, i) => <p key={i} className="text-xs text-muted-foreground">• {p}</p>)}
        </div>
      )}
      <div>
        <p className="text-[10px] text-gold uppercase tracking-wider mb-1">Mensaje de seguimiento</p>
        <textarea value={followUp} onChange={(e) => setFollowUp(e.target.value)}
          className="w-full bg-white/5 border border-border rounded-xl p-3 text-sm text-foreground focus:outline-none focus:border-gold/50 h-32 resize-none" />
        <button
          onClick={() => { navigator.clipboard.writeText(followUp); setCopied(true); setTimeout(() => setCopied(false), 2000) }}
          className="glass-card text-xs px-3 py-2 rounded-xl hover:bg-white/[0.04] flex items-center gap-1 mt-2">
          {copied ? <><Check className="w-3 h-3 text-green-400" /> Copiado</> : <><Copy className="w-3 h-3" /> Copiar mensaje</>}
        </button>
      </div>
    </div>
  )
}

function SummaryTab({ questions, transcript, investorName, investorFirm, durationSeconds }: {
  questions: CallQuestion[]; transcript: string; investorName: string; investorFirm: string; durationSeconds: number | null
}) {
  const { user } = useAuth()
  const [summary, setSummary] = useState<{ summary: string; keyNumbers: string[]; sentiment: string } | null>(null)
  const [loading, setLoading] = useState(false)

  const highRisk = questions.filter(q => q.risk_level === 'high').length
  const medRisk = questions.filter(q => q.risk_level === 'medium').length
  const lowRisk = questions.filter(q => q.risk_level === 'low' || !q.risk_level).length

  const categoryCounts: Record<string, number> = {}
  questions.forEach(q => {
    const cat = q.category || 'other'
    categoryCounts[cat] = (categoryCounts[cat] || 0) + 1
  })
  const totalCat = Object.values(categoryCounts).reduce((a, b) => a + b, 0) || 1

  async function handleGenerateSummary() {
    setLoading(true)
    try {
      const qText = questions.map(q =>
        `[${q.risk_level?.toUpperCase()}] (${q.category}) ${q.question_text}`
      ).join('\n')
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: await getLLMHeaders(user),
        body: JSON.stringify({ action: 'generate_summary', questions: qText, transcript }),
      })
      const data = await res.json()
      setSummary(data)
    } catch {
      toast.error('Summary generation failed')
    }
    setLoading(false)
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
        <span className="flex items-center gap-1.5 text-muted-foreground">
          <Calendar className="w-3.5 h-3.5 text-gold" />
          {new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
        </span>
        <span className="flex items-center gap-1.5 text-muted-foreground">
          <Clock className="w-3.5 h-3.5 text-gold" />
          {formatDuration(durationSeconds)}
        </span>
        <span className="text-muted-foreground/40">|</span>
        <span className="text-foreground font-medium">{investorName}</span>
        {investorFirm && <span className="text-muted-foreground/60">{investorFirm}</span>}
      </div>

      <div className="grid grid-cols-4 gap-3">
        <div className="glass-card rounded-xl p-3 text-center">
          <p className="text-2xl font-bold text-foreground">{questions.length}</p>
          <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Total</p>
        </div>
        <div className="glass-card rounded-xl p-3 text-center border-red-500/15">
          <p className="text-2xl font-bold text-red-400">{highRisk}</p>
          <p className="text-[10px] text-muted-foreground uppercase tracking-wider">High Risk</p>
        </div>
        <div className="glass-card rounded-xl p-3 text-center border-yellow-500/15">
          <p className="text-2xl font-bold text-yellow-400">{medRisk}</p>
          <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Medium</p>
        </div>
        <div className="glass-card rounded-xl p-3 text-center border-green-500/15">
          <p className="text-2xl font-bold text-green-400">{lowRisk}</p>
          <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Low Risk</p>
        </div>
      </div>

      {Object.keys(categoryCounts).length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Categories</p>
          {Object.entries(categoryCounts)
            .sort(([, a], [, b]) => b - a)
            .map(([cat, count]) => (
              <div key={cat} className="flex items-center gap-3">
                <span className="text-xs text-muted-foreground w-24 truncate">{categoryLabels[cat] || cat}</span>
                <div className="flex-1 h-2 rounded-full bg-white/5 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gold/60 transition-all"
                    style={{ width: `${(count / totalCat) * 100}%` }}
                  />
                </div>
                <span className="text-xs text-muted-foreground/60 w-6 text-right">{count}</span>
              </div>
            ))}
        </div>
      )}

      {!summary && (
        <button
          onClick={handleGenerateSummary}
          disabled={loading}
          className="gold-gradient text-primary-foreground font-semibold px-4 py-2.5 rounded-xl text-sm flex items-center gap-2 disabled:opacity-50"
        >
          {loading ? (
            <><div className="w-4 h-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" /> Analyzing...</>
          ) : (
            <><Sparkles className="w-4 h-4" /> Generate AI Summary</>
          )}
        </button>
      )}

      {summary && (
        <div className="space-y-3">
          <div className="flex items-start gap-2">
            {summary.sentiment === 'positive' && <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-green-500/10 text-green-400">Positive</span>}
            {summary.sentiment === 'skeptical' && <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-red-500/10 text-red-400">Skeptical</span>}
            {summary.sentiment === 'neutral' && <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-blue-500/10 text-blue-400">Neutral</span>}
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed">{summary.summary}</p>
          {summary.keyNumbers.length > 0 && (
            <div className="glass-card rounded-xl p-3 border-gold/10">
              <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider mb-2">Key Numbers</p>
              <div className="flex flex-wrap gap-1.5">
                {summary.keyNumbers.map((n, i) => (
                  <span key={i} className="text-xs bg-gold/10 text-gold px-2 py-0.5 rounded-lg">{n}</span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function QuestionsTab({ questions }: { questions: CallQuestion[] }) {
  return (
    <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
      {questions.length === 0 ? (
        <p className="text-sm text-muted-foreground/60 italic">No questions detected.</p>
      ) : (
        [...questions].map((q, i) => (
          <div key={q.id || i} className="glass-card rounded-xl p-3">
            <div className="flex items-start justify-between gap-2 mb-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                {q.category && (
                  <span className="text-[10px] text-gold font-medium bg-gold/5 px-1.5 py-0.5 rounded">{categoryLabels[q.category] || q.category}</span>
                )}
                {q.risk_level && (
                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${q.risk_level === 'high' ? 'bg-red-500/10 text-red-400' : q.risk_level === 'medium' ? 'bg-yellow-500/10 text-yellow-400' : 'bg-green-500/10 text-green-400'}`}>
                    {q.risk_level}
                  </span>
                )}
              </div>
            </div>
            <p className="text-sm font-medium mb-1.5">&ldquo;{q.question_text}&rdquo;</p>
            {q.suggested_answer && (
              <p className="text-xs text-muted-foreground/80 line-clamp-2">
                <span className="text-gold/80">Answer:</span> {q.suggested_answer}
              </p>
            )}
          </div>
        ))
      )}
    </div>
  )
}

function TranscriptTab({ text, timeline }: { text: string; timeline?: ConversationEntry[] }) {
  const [expanded, setExpanded] = useState(false)
  const preview = text.slice(0, 500)

  if (timeline && timeline.length > 0) {
    const previewTimeline = expanded ? timeline : timeline.slice(-20)
    return (
      <div>
        <div className="glass-card rounded-xl p-3 max-h-80 overflow-y-auto space-y-2">
          {previewTimeline.map((entry, i) => (
            <div key={i} className="flex items-start gap-2">
              <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded flex-shrink-0 mt-0.5 ${
                entry.speaker === 'founder'
                  ? 'bg-gold/10 text-gold'
                  : 'bg-blue-500/10 text-blue-400'
              }`}>
                {entry.speaker === 'founder' ? 'You' : 'Inv'}
              </span>
              <span className="text-xs text-muted-foreground leading-relaxed">{entry.text}</span>
            </div>
          ))}
          {!expanded && timeline.length > 20 && (
            <button onClick={() => setExpanded(true)} className="text-xs text-gold">Show all ({timeline.length} entries)</button>
          )}
        </div>
        {expanded && (
          <button onClick={() => setExpanded(false)} className="text-xs text-gold mt-2">Show less</button>
        )}
      </div>
    )
  }

  if (!text) return <p className="text-sm text-muted-foreground/60 italic">No transcript recorded.</p>

  return (
    <div>
      <div className="glass-card rounded-xl p-3 text-xs text-muted-foreground font-mono leading-relaxed whitespace-pre-wrap max-h-80 overflow-y-auto">
        {expanded ? text : preview}
      </div>
      {text.length > 500 && (
        <button onClick={() => setExpanded(!expanded)} className="text-xs text-gold hover:text-gold-light mt-2">
          {expanded ? 'Show less' : `Show all (${text.length} chars)`}
        </button>
      )}
    </div>
  )
}

function ObjectionsTab({ questions, callId }: { questions: CallQuestion[]; callId: string }) {
  const objections = questions.filter(q => q.risk_level === 'high' || q.risk_level === 'medium')

  if (objections.length === 0) {
    return <p className="text-sm text-muted-foreground/60 italic">No critical objections detected. Good call!</p>
  }

  return (
    <div className="space-y-3">
      {objections.map((q, i) => (
        <div key={i} className={`glass-card rounded-xl p-3 ${q.risk_level === 'high' ? 'border-red-500/20' : 'border-yellow-500/20'}`}>
          <div className="flex items-center gap-2 mb-1">
            <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${q.risk_level === 'high' ? 'bg-red-500/10 text-red-400' : 'bg-yellow-500/10 text-yellow-400'}`}>
              {q.risk_level}
            </span>
            <span className="text-xs text-muted-foreground/60">{q.category}</span>
          </div>
          <p className="text-sm">{q.question_text}</p>
          {q.suggested_answer && (
            <p className="text-xs text-muted-foreground mt-1.5 line-clamp-2">
              <span className="text-gold">Suggested:</span> {q.suggested_answer}
            </p>
          )}
        </div>
      ))}
      <button
        onClick={async () => {
          void supabase.from('call_actions').insert(
            objections.map(q => ({ call_id: callId, type: 'objection', content: q.question_text, status: 'pending' }))
          )
        }}
        className="glass-card text-xs px-3 py-2 rounded-xl hover:bg-white/[0.04] flex items-center gap-1"
      >
        <Target className="w-3 h-3" /> Log All Objections
      </button>
    </div>
  )
}

function EmailTab({ questions, transcript, investorName, investorFirm }: {
  questions: CallQuestion[]; transcript: string; investorName: string; investorFirm: string
}) {
  const { user } = useAuth()
  const [emailDraft, setEmailDraft] = useState('')
  const [generating, setGenerating] = useState(false)
  const [copied, setCopied] = useState(false)

  async function handleGenerate() {
    setGenerating(true)
    try {
      const qText = [
        questions.map(q => `Q: ${q.question_text}`).join('\n'),
        transcript ? `\nTranscript:\n${transcript.slice(0, 3000)}` : '',
      ].join('\n')
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: await getLLMHeaders(user),
        body: JSON.stringify({ action: 'generate_followup', questions: qText, investor_name: investorName, investor_firm: investorFirm }),
      })
      const data = await res.json()
      setEmailDraft(data.email || '')
    } catch {
      toast.error('Email generation failed')
      setEmailDraft(`Subject: Follow-up from our conversation\n\nHi ${investorName},\n\nThank you for the call. I wanted to follow up on a few points we discussed...`)
    }
    setGenerating(false)
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">Generate a follow-up email based on what was discussed.</p>
      {!emailDraft && (
        <button
          onClick={handleGenerate}
          disabled={generating}
          className="gold-gradient text-primary-foreground font-semibold px-4 py-2 rounded-xl text-sm flex items-center gap-2 disabled:opacity-50"
        >
          {generating ? (
            <><div className="w-4 h-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" /> Generating...</>
          ) : (
            <><Mail className="w-4 h-4" /> Generate Email</>
          )}
        </button>
      )}
      {emailDraft && (
        <div className="space-y-2">
          <textarea
            value={emailDraft}
            onChange={(e) => setEmailDraft(e.target.value)}
            className="w-full bg-white/5 border border-border rounded-xl p-3 text-sm text-foreground focus:outline-none focus:border-gold/50 h-40 resize-none"
          />
          <button
            onClick={() => { navigator.clipboard.writeText(emailDraft); setCopied(true); setTimeout(() => setCopied(false), 2000) }}
            className="glass-card text-xs px-3 py-2 rounded-xl hover:bg-white/[0.04] flex items-center gap-1"
          >
            {copied ? <><Check className="w-3 h-3 text-green-400" /> Copied</> : <><Copy className="w-3 h-3" /> Copy</>}
          </button>
        </div>
      )}
    </div>
  )
}

function MaterialsTab({ callId }: { callId: string }) {
  const [materials, setMaterials] = useState<PromisedMaterial[]>([])
  const [input, setInput] = useState('')

  function addMaterial() {
    if (!input.trim()) return
    const item: PromisedMaterial = { id: crypto.randomUUID(), text: input.trim(), done: false }
    setMaterials(prev => [...prev, item])
    setInput('')
    void supabase.from('call_actions').insert({ call_id: callId, type: 'promised_material', content: item.text, status: 'pending' })
  }

  function toggleMaterial(id: string) {
    setMaterials(prev => prev.map(m => m.id === id ? { ...m, done: !m.done } : m))
  }

  function removeMaterial(id: string) {
    setMaterials(prev => prev.filter(m => m.id !== id))
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">Track things you promised to send or do after this call.</p>
      <div className="flex items-center gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') addMaterial() }}
          placeholder="e.g. Send data room link..."
          className="flex-1 bg-white/5 border border-border rounded-xl px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-gold/50"
        />
        <button
          onClick={addMaterial}
          disabled={!input.trim()}
          className="gold-gradient text-primary-foreground font-semibold p-2 rounded-xl disabled:opacity-50"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>
      {materials.length === 0 ? (
        <p className="text-sm text-muted-foreground/40 italic">No promised materials yet.</p>
      ) : (
        <div className="space-y-1.5">
          {materials.map(m => (
            <div key={m.id} className="flex items-center gap-2 glass-card rounded-xl px-3 py-2">
              <button onClick={() => toggleMaterial(m.id)} className={`w-4 h-4 rounded border flex items-center justify-center transition ${m.done ? 'bg-green-500 border-green-500' : 'border-border hover:border-gold/50'}`}>
                {m.done && <Check className="w-3 h-3 text-white" />}
              </button>
              <span className={`flex-1 text-sm ${m.done ? 'line-through text-muted-foreground/40' : 'text-foreground'}`}>{m.text}</span>
              <button onClick={() => removeMaterial(m.id)} className="text-muted-foreground/30 hover:text-red-400 transition">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function CRMTab({ investorName, investorFirm, questions }: {
  investorName: string; investorFirm: string; callId: string; questions: CallQuestion[]
}) {
  const { user } = useAuth()
  const [crmStatus, setCrmStatus] = useState<string | null>(null)

  async function saveCRM(status: string) {
    if (!user) return
    setCrmStatus(status)
    try {
      await supabase.from('investor_crm').upsert({
        user_id: user.id, investor_name: investorName, investor_firm: investorFirm, status,
        notes: questions.map(q => `${q.category}: ${q.question_text}`).join('\n'),
        meeting_date: new Date().toISOString(),
      }, { onConflict: 'user_id,investor_name,investor_firm' })
    } catch {
      toast.error('Failed to save CRM entry')
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">Update investor status for future calls.</p>
      <div className="grid grid-cols-2 gap-2">
        {[
          { value: 'warm', label: 'Warm', color: 'bg-green-500/10 text-green-400 border-green-500/20' },
          { value: 'skeptical', label: 'Skeptical', color: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20' },
          { value: 'ask_again', label: 'Ask Again', color: 'bg-orange-500/10 text-orange-400 border-orange-500/20' },
          { value: 'send_data_room', label: 'Send Data Room', color: 'bg-blue-500/10 text-blue-400 border-blue-500/20' },
          { value: 'passed', label: 'Passed', color: 'bg-red-500/10 text-red-400 border-red-500/20' },
          { value: 'invested', label: 'Invested!', color: 'bg-gold/10 text-gold border-gold/20' },
        ].map(opt => (
          <button
            key={opt.value}
            onClick={() => saveCRM(opt.value)}
            className={`text-left glass-card rounded-xl p-3 text-xs font-medium transition border ${crmStatus === opt.value ? opt.color : 'hover:bg-white/[0.03]'}`}
          >
            {opt.label}
            {crmStatus === opt.value && <Check className="w-3 h-3 inline ml-1" />}
          </button>
        ))}
      </div>
      {crmStatus && <p className="text-xs text-green-400/80 flex items-center gap-1"><Check className="w-3 h-3" /> Saved</p>}
    </div>
  )
}

function ImproveTab({ questions }: { questions: CallQuestion[] }) {
  const { user } = useAuth()
  const [result, setResult] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleGenerate() {
    setLoading(true)
    try {
      const qText = questions.map(q => `[${q.risk_level?.toUpperCase()}] ${q.question_text}`).join('\n')
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: await getLLMHeaders(user),
        body: JSON.stringify({ action: 'generate_improvements', questions: qText }),
      })
      const data = await res.json()
      setResult(data.improvements || '')
    } catch {
      toast.error('Improvements generation failed')
      setResult('Review your answers to high-risk questions. Prepare specific metrics for next time.')
    }
    setLoading(false)
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">AI-powered suggestions for your next investor call.</p>
      {!result && (
        <button onClick={handleGenerate} disabled={loading}
          className="gold-gradient text-primary-foreground font-semibold px-4 py-2 rounded-xl text-sm flex items-center gap-2 disabled:opacity-50"
        >
          {loading ? <><div className="w-4 h-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" /> Analyzing...</> : <><Sparkles className="w-4 h-4" /> Get Improvement Tips</>}
        </button>
      )}
      {result && <div className="glass-card rounded-xl p-4 border-gold/10"><p className="text-sm text-muted-foreground whitespace-pre-wrap">{result}</p></div>}
    </div>
  )
}

export function AfterCallPanel({ questions, transcript, callId, investorName, investorFirm, durationSeconds, conversationTimeline, mode, clientId, onClose }: AfterCallPanelProps) {
  const meetingMode = getMode(mode)
  const isSales = meetingMode.recapType !== 'investor'
  const [activeTab, setActiveTab] = useState(isSales ? 'recap' : 'summary')

  const tabs = [
    ...(isSales ? [{ id: 'recap', label: 'Resultado', icon: Award }] : []),
    { id: 'summary', label: 'Resumen', icon: BarChart3 },
    { id: 'questions', label: isSales ? 'Detectado' : 'Questions', icon: MessageSquare },
    { id: 'transcript', label: 'Transcripción', icon: FileText },
    { id: 'objections', label: 'Objeciones', icon: AlertTriangle },
    { id: 'materials', label: 'Pendientes', icon: ClipboardList },
    { id: 'email', label: 'Mensaje', icon: Mail },
    { id: 'crm', label: 'CRM', icon: TrendingUp },
    { id: 'improve', label: 'Mejorar', icon: Sparkles },
  ]

  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass-card rounded-2xl overflow-hidden border-gold/20"
    >
      <div className="p-5 border-b border-border">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold text-lg">Resumen &mdash; {investorName || 'Reunión'}</h2>
            <p className="text-xs text-muted-foreground mt-0.5">{meetingMode.label} &middot; {questions.length} detectados &middot; {formatDuration(durationSeconds)}</p>
          </div>
          <button onClick={onClose} className="glass-card text-xs px-3 py-2 rounded-xl hover:bg-white/[0.04] flex items-center gap-1">
            Close <X className="w-3 h-3" />
          </button>
        </div>
      </div>

      <div className="flex border-b border-border overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {tabs.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-1.5 px-3.5 py-3 text-xs font-medium border-b-2 transition whitespace-nowrap ${
              activeTab === tab.id
                ? 'border-gold text-gold'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            <tab.icon className="w-3.5 h-3.5" />
            {tab.label}
          </button>
        ))}
      </div>

      <div className="p-5">
        <AnimatePresence mode="wait">
          {activeTab === 'recap' && (
            <motion.div key="recap" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <RecapTab mode={meetingMode} transcript={transcript} timeline={conversationTimeline} clientId={clientId} clientName={investorName} onClose={onClose} callId={callId} />
            </motion.div>
          )}
          {activeTab === 'summary' && (
            <motion.div key="summary" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <SummaryTab questions={questions} transcript={transcript} investorName={investorName} investorFirm={investorFirm} durationSeconds={durationSeconds} />
            </motion.div>
          )}
          {activeTab === 'questions' && (
            <motion.div key="questions" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <QuestionsTab questions={questions} />
            </motion.div>
          )}
          {activeTab === 'transcript' && (
            <motion.div key="transcript" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <TranscriptTab text={transcript} timeline={conversationTimeline} />
            </motion.div>
          )}
          {activeTab === 'objections' && (
            <motion.div key="objections" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <ObjectionsTab questions={questions} callId={callId} />
            </motion.div>
          )}
          {activeTab === 'materials' && (
            <motion.div key="materials" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <MaterialsTab callId={callId} />
            </motion.div>
          )}
          {activeTab === 'email' && (
            <motion.div key="email" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <EmailTab questions={questions} transcript={transcript} investorName={investorName} investorFirm={investorFirm} />
            </motion.div>
          )}
          {activeTab === 'crm' && (
            <motion.div key="crm" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <CRMTab investorName={investorName} investorFirm={investorFirm} callId={callId} questions={questions} />
            </motion.div>
          )}
          {activeTab === 'improve' && (
            <motion.div key="improve" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <ImproveTab questions={questions} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  )
}
