'use client'

import { motion, AnimatePresence } from 'framer-motion'
import {
  AlertTriangle, Ear, MessageCircleQuestion, Quote, Sparkles, Target, Puzzle, Repeat2, ArrowRight, Check,
} from 'lucide-react'
import type { MeetingMode } from '@/lib/modes'
import {
  CALL_PHASES, THREE_D, LEVEL_LABELS, threeDReady, type CallPhaseId, type ThreeD,
} from '@/lib/salesMethod'
import type { Solution } from '@/lib/solutions'

const TARGET_LABELS: Record<string, string> = {
  dolor: 'Dolor',
  dinero: 'Dinero',
  deseo: 'Deseo',
  decisor: 'Decisor',
  urgencia: 'Urgencia',
  contexto: 'Contexto',
}

// ---------------------------------------------------------------------------
// Phase rail: F1 → F4 with the chain of "síes pequeños"
// ---------------------------------------------------------------------------
export function PhaseRail({ mode, phase, covered }: { mode: MeetingMode; phase: CallPhaseId | null; covered: string[] }) {
  const phases = CALL_PHASES.filter((p) => mode.phases?.includes(p.id))
  if (!phases.length) return null
  const yesItems = mode.objectives.filter((o) => o.yes)
  const yesDone = yesItems.filter((o) => covered.includes(o.id)).length
  const current = phases.find((p) => p.id === phase) || phases[0]

  return (
    <div className="glass-card rounded-2xl p-4 border-gold/10">
      <div className="flex items-center gap-1.5">
        {phases.map((p, i) => {
          const items = mode.objectives.filter((o) => o.phase === p.id)
          const done = items.filter((o) => covered.includes(o.id)).length
          const active = p.id === current.id
          const complete = items.length > 0 && done === items.length
          return (
            <div key={p.id} className="flex-1 flex items-center gap-1.5 min-w-0">
              <div
                className={`flex-1 rounded-xl px-3 py-2 border transition min-w-0 ${
                  active ? 'border-gold/50 bg-gold/[0.07]' : complete ? 'border-green-500/20 bg-green-500/[0.04]' : 'border-border/50'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className={`text-[10px] font-bold uppercase tracking-wider ${active ? 'text-gold' : 'text-muted-foreground/60'}`}>
                    F{i + 1}
                  </span>
                  {items.length > 0 && (
                    <span className={`text-[10px] ${complete ? 'text-green-400' : 'text-muted-foreground/50'}`}>
                      {done}/{items.length}
                    </span>
                  )}
                </div>
                <p className={`text-xs font-medium truncate ${active ? 'text-foreground' : 'text-muted-foreground'}`}>{p.label}</p>
              </div>
              {i < phases.length - 1 && <ArrowRight className="w-3 h-3 text-muted-foreground/30 flex-shrink-0" />}
            </div>
          )
        })}
      </div>
      <div className="mt-3 flex items-start justify-between gap-3">
        <p className="text-xs text-muted-foreground leading-relaxed">
          <span className="text-foreground font-medium">{current.title}.</span>{' '}
          {current.gate && <>Puerta: {current.gate}.</>}
        </p>
        {yesItems.length > 0 && (
          <div className="flex items-center gap-1 flex-shrink-0" title="Cadena de síes pequeños">
            <span className="text-[10px] text-muted-foreground/60 uppercase tracking-wider mr-1">Síes</span>
            {yesItems.map((o) => (
              <span
                key={o.id}
                title={o.label}
                className={`w-2.5 h-2.5 rounded-full border ${covered.includes(o.id) ? 'bg-gold border-gold' : 'border-border'}`}
              />
            ))}
            <span className="text-[10px] text-gold ml-1">{yesDone}/{yesItems.length}</span>
          </div>
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// 80/20 talk meter
// ---------------------------------------------------------------------------
export function TalkMeter({ franPct, target, estimated }: { franPct: number | null; target: number; estimated: boolean }) {
  const pct = franPct ?? 0
  const over = pct - target
  const tone = franPct === null ? 'idle' : over <= 10 ? 'good' : over <= 25 ? 'warn' : 'bad'
  const barColor = tone === 'good' ? 'bg-green-400' : tone === 'warn' ? 'bg-amber-400' : tone === 'bad' ? 'bg-red-400' : 'bg-muted-foreground/30'
  const message =
    franPct === null
      ? 'Midiendo…'
      : tone === 'good'
        ? target <= 30 ? 'Bien: él habla, tú guías.' : 'Buen ritmo de presentación.'
        : tone === 'warn'
          ? 'Estás hablando de más. Pregunta y calla.'
          : 'Demasiado. Haz una pregunta corta y escucha.'

  return (
    <div className="glass-card rounded-2xl p-4">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <Ear className="w-3.5 h-3.5 text-gold" />
          <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Escucha</span>
        </div>
        <span className="text-[10px] text-muted-foreground/60">
          objetivo: tú ≤{target}%{estimated ? ' · estimado' : ''}
        </span>
      </div>
      <div className="relative h-2.5 rounded-full bg-white/5 overflow-hidden">
        <motion.div className={`h-full ${barColor}`} initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.5 }} />
        <div className="absolute top-0 bottom-0 w-px bg-gold" style={{ left: `${target}%` }} />
      </div>
      <div className="flex items-center justify-between mt-2 text-xs">
        <span className="text-muted-foreground">
          Tú <span className="text-foreground font-semibold">{franPct === null ? '—' : `${pct}%`}</span>
          {' · '}Cliente <span className="text-foreground font-semibold">{franPct === null ? '—' : `${100 - pct}%`}</span>
        </span>
      </div>
      <p className={`text-[11px] mt-1 ${tone === 'bad' ? 'text-red-400' : tone === 'warn' ? 'text-amber-400' : 'text-muted-foreground'}`}>{message}</p>
    </div>
  )
}

// ---------------------------------------------------------------------------
// 3D panel: Dolor · Dinero · Deseo with evidence
// ---------------------------------------------------------------------------
export function ThreeDPanel({ threeD, compact = false }: { threeD: ThreeD; compact?: boolean }) {
  const ready = threeDReady(threeD)
  return (
    <div className={`glass-card rounded-2xl p-4 ${ready ? 'border-green-500/30' : 'border-gold/10'}`}>
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Target className="w-3.5 h-3.5 text-gold" />
          <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Las 3D</span>
        </div>
        {ready && (
          <span className="text-[10px] font-bold uppercase tracking-wider text-green-400 flex items-center gap-1">
            <Check className="w-3 h-3" /> Lista para propuesta
          </span>
        )}
      </div>
      <div className={`grid ${compact ? 'grid-cols-1 gap-3' : 'sm:grid-cols-3 gap-3'}`}>
        {THREE_D.map(({ key, label, hint }) => {
          const d = threeD[key]
          return (
            <div key={key} className="rounded-xl bg-white/[0.02] border border-border/50 p-3" title={hint}>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-sm font-semibold">{label}</span>
                <span className={`text-[10px] ${d.level >= 2 ? 'text-green-400' : d.level === 1 ? 'text-amber-400' : 'text-muted-foreground/50'}`}>
                  {LEVEL_LABELS[d.level]}
                </span>
              </div>
              <div className="flex gap-1 mb-2">
                {[1, 2, 3].map((n) => (
                  <div key={n} className={`h-1.5 flex-1 rounded-full ${d.level >= n ? (d.level >= 2 ? 'bg-green-400' : 'bg-amber-400') : 'bg-white/5'}`} />
                ))}
              </div>
              {d.evidence ? (
                <p className="text-xs text-foreground/90 leading-relaxed flex gap-1.5">
                  <Quote className="w-3 h-3 text-gold/60 flex-shrink-0 mt-0.5" />
                  <span className="italic">{d.evidence}</span>
                </p>
              ) : (
                <p className="text-[11px] text-muted-foreground/50">{hint}</p>
              )}
              {d.missing && d.level < 3 && (
                <p className="text-[11px] text-amber-400/80 mt-1.5">Falta: {d.missing}</p>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// "Pregunta ahora" — the 1-3 sharpest questions (or closing lines in a proposal call)
// ---------------------------------------------------------------------------
export function CoachQuestions({
  questions, isProposal, loading,
}: {
  questions: { q: string; why: string; target: string }[]
  isProposal: boolean
  loading: boolean
}) {
  return (
    <div className="glass-card rounded-2xl p-4 border-gold/30 bg-gold/[0.03]">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <MessageCircleQuestion className="w-3.5 h-3.5 text-gold" />
          <span className="text-[10px] font-bold text-gold uppercase tracking-wider">
            {isProposal ? 'Qué decir ahora' : 'Pregunta ahora'}
          </span>
        </div>
        {loading && <div className="w-3 h-3 border-2 border-gold border-t-transparent rounded-full animate-spin" />}
      </div>
      {questions.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          {loading ? 'Liss está escuchando…' : 'En cuanto haya conversación, aquí verás la siguiente pregunta precisa.'}
        </p>
      ) : (
        <div className="space-y-2.5">
          <AnimatePresence mode="popLayout">
            {questions.map((q, i) => (
              <motion.div
                key={q.q}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className={i === 0 ? '' : 'opacity-75'}
              >
                <p className={`${i === 0 ? 'text-base font-semibold' : 'text-sm font-medium'} leading-snug`}>{q.q}</p>
                <div className="flex items-center gap-2 mt-1">
                  {TARGET_LABELS[q.target] && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-gold/10 text-gold">{TARGET_LABELS[q.target]}</span>
                  )}
                  {q.why && <span className="text-[11px] text-muted-foreground">{q.why}</span>}
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  )
}

export function CoachAlert({ alert }: { alert: string }) {
  if (!alert) return null
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      className="rounded-2xl px-4 py-3 border border-amber-500/30 bg-amber-500/[0.07] flex items-start gap-2.5"
    >
      <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
      <p className="text-sm text-amber-100/90 leading-relaxed">{alert}</p>
    </motion.div>
  )
}

export function ReinforceCard({ items }: { items: string[] }) {
  if (!items.length) return null
  return (
    <div className="glass-card rounded-2xl p-4">
      <div className="flex items-center gap-2 mb-2">
        <Sparkles className="w-3.5 h-3.5 text-gold" />
        <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Refuerza</span>
      </div>
      <ul className="space-y-1.5">
        {items.map((r) => (
          <li key={r} className="text-xs leading-relaxed flex gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-gold mt-1.5 flex-shrink-0" />
            {r}
          </li>
        ))}
      </ul>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Mirroring — the client's own words, to reuse when presenting
// ---------------------------------------------------------------------------
export function MirrorPanel({ terms, emphasize }: { terms: string[]; emphasize: boolean }) {
  return (
    <div className={`glass-card rounded-2xl p-4 ${emphasize ? 'border-gold/40' : ''}`}>
      <div className="flex items-center gap-2 mb-1">
        <Repeat2 className="w-3.5 h-3.5 text-gold" />
        <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Sus palabras</span>
      </div>
      <p className="text-[11px] text-muted-foreground/70 mb-2.5">
        {emphasize ? 'Preséntale la solución con estas expresiones, no con las tuyas.' : 'Liss apunta cómo habla. Úsalas al final.'}
      </p>
      {terms.length === 0 ? (
        <p className="text-xs text-muted-foreground/50">Aún nada.</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {terms.slice(0, 14).map((t) => (
            <span key={t} className="text-xs px-2 py-1 rounded-lg bg-white/5 border border-border/50">“{t}”</span>
          ))}
        </div>
      )}
    </div>
  )
}

export function SolutionMatch({ match, catalog }: { match: { id: string; fit: number; why: string } | null; catalog: Solution[] }) {
  const sol = match?.id ? catalog.find((s) => s.id === match.id) : undefined
  return (
    <div className="glass-card rounded-2xl p-4">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <Puzzle className="w-3.5 h-3.5 text-gold" />
          <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Solución que encaja</span>
        </div>
        {sol && <span className="text-[10px] text-gold font-semibold">{match!.fit}%</span>}
      </div>
      {sol ? (
        <>
          <p className="text-sm font-semibold">{sol.name}</p>
          <p className="text-[11px] text-muted-foreground">{sol.price}</p>
          {match!.why && <p className="text-xs mt-1.5 leading-relaxed">{match!.why}</p>}
          {sol.gateway && <p className="text-[11px] text-muted-foreground/70 mt-1.5">Paso previo: {sol.gateway}</p>}
        </>
      ) : (
        <p className="text-xs text-muted-foreground/50">Liss la elegirá cuando conozca el dolor.</p>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Live reply: the client just asked / pushed back → what Fran says, written as it arrives
// ---------------------------------------------------------------------------
export function LiveReplyCard({
  said, answer, prepared, objection, streaming, flags = [],
}: {
  said: string
  answer: string
  prepared: string
  flags?: string[]
  objection: boolean
  streaming: boolean
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      className={`glass-card rounded-2xl p-4 ${objection ? 'border-orange-400/30 bg-orange-400/[0.04]' : 'border-sky-400/30 bg-sky-400/[0.04]'}`}
    >
      <div className="flex items-center gap-2 mb-2">
        <Ear className={`w-3.5 h-3.5 ${objection ? 'text-orange-300' : 'text-sky-300'}`} />
        <span className={`text-[10px] font-bold uppercase tracking-wider ${objection ? 'text-orange-300' : 'text-sky-300'}`}>
          {objection ? 'Objeción · responde así' : 'Te pregunta · responde así'}
        </span>
      </div>
      <p className="text-xs text-muted-foreground italic mb-2">«{said}»</p>
      <p className="text-base font-semibold leading-snug min-h-[1.5rem]">
        {answer}
        {streaming && <span className="inline-block w-[2px] h-4 bg-gold ml-0.5 align-middle animate-pulse" />}
        {!answer && !streaming && <span className="text-muted-foreground text-sm font-normal">…</span>}
      </p>
      {flags.map((f) => (
        <p key={f} className="text-[11px] text-orange-300 mt-1.5 flex items-start gap-1.5">
          <AlertTriangle className="w-3 h-3 mt-0.5 flex-shrink-0" />{f}
        </p>
      ))}
      {prepared && (
        <p className="text-xs text-muted-foreground mt-2 border-t border-border/40 pt-2">
          <span className="text-gold font-medium">De tu banco de respuestas:</span> {prepared}
        </p>
      )}
    </motion.div>
  )
}

// ---------------------------------------------------------------------------
// Freshness: is what Fran sees about what was just said?
// ---------------------------------------------------------------------------
export function LivePulseBadge({
  lastLineAt, lastAnswerAt, busy, lastMs,
}: {
  lastLineAt: number
  lastAnswerAt: number
  busy: 'reply' | 'next' | 'deep' | null
  lastMs: number | null
}) {
  const behind = lastLineAt > lastAnswerAt && (busy === 'reply' || busy === 'next')
  const label = !lastLineAt
    ? 'Escuchando'
    : behind
      ? busy === 'reply' ? 'Preparando la respuesta…' : 'Pensando la siguiente…'
      : `Al día${lastMs ? ` · ${(lastMs / 1000).toFixed(1).replace('.', ',')} s` : ''}`
  return (
    <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground" title="Tiempo que tardó Liss en ponerse al día con la última frase">
      <span className={`w-1.5 h-1.5 rounded-full ${behind ? 'bg-gold animate-pulse' : 'bg-green-400'}`} />
      {label}
      {busy === 'deep' && !behind && <span className="text-muted-foreground/50">· leyendo las 3D</span>}
    </div>
  )
}
