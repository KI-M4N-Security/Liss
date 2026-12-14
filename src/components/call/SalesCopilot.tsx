'use client'

import { motion } from 'framer-motion'
import Link from 'next/link'
import {
  Filter, ClipboardList, Handshake, TrendingUp,
  Check, ArrowRight, Compass, Target, Link2, UserRound, ScrollText,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { VISIBLE_MODES, type MeetingMode, type MeetingModeId } from '@/lib/modes'
import { CALL_PHASES } from '@/lib/salesMethod'
import type { Client } from '@/stores/clientStore'

const ICONS: Record<string, LucideIcon> = {
  Filter, ClipboardList, Handshake, TrendingUp,
}

function iconFor(name: string): LucideIcon {
  return ICONS[name] || Target
}

// ---------------------------------------------------------------------------
// Pre-meeting: pick the meeting type + load the prospect/deal
// ---------------------------------------------------------------------------
export function ModeSelector({
  mode, onModeChange,
  businessName, onBusinessName,
  businessType, onBusinessType,
  previewUrl, onPreviewUrl,
  onStart, onManual,
  clients, clientId, onClient,
}: {
  mode: MeetingModeId
  onModeChange: (m: MeetingModeId) => void
  businessName: string
  onBusinessName: (v: string) => void
  businessType: string
  onBusinessType: (v: string) => void
  previewUrl: string
  onPreviewUrl: (v: string) => void
  onStart: () => void
  onManual: () => void
  clients: Client[]
  clientId: string | null
  onClient: (id: string | null) => void
}) {
  const active = VISIBLE_MODES.find((m) => m.id === mode) || VISIBLE_MODES[0]
  const client = clients.find((c) => c.id === clientId)

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-3">
          Tipo de reunión
        </p>
        <div className="grid sm:grid-cols-3 gap-3">
          {VISIBLE_MODES.map((m) => {
            const Icon = iconFor(m.icon)
            const selected = m.id === mode
            return (
              <button
                key={m.id}
                onClick={() => onModeChange(m.id)}
                className={`text-left glass-card rounded-2xl p-4 transition border ${
                  selected ? 'border-gold/50 bg-gold/[0.04]' : 'border-transparent hover:bg-white/[0.03]'
                }`}
              >
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center mb-3 ${selected ? 'bg-gold/20' : 'bg-gold/10'}`}>
                  <Icon className="w-5 h-5 text-gold" />
                </div>
                <div className="flex items-center gap-1.5">
                  <h3 className="font-semibold text-sm">{m.label}</h3>
                  {selected && <Check className="w-3.5 h-3.5 text-gold" />}
                </div>
                <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{m.tagline}</p>
                {m.rule && <p className="text-[11px] text-gold/80 mt-2 leading-relaxed">{m.rule}</p>}
              </button>
            )
          })}
        </div>
      </div>

      <div className="glass-card rounded-2xl p-5 border-gold/10 space-y-4">
        <div>
          <label className="text-xs text-muted-foreground mb-1 flex items-center gap-1.5">
            <UserRound className="w-3 h-3" /> Cliente
          </label>
          <div className="flex gap-2">
            <select
              value={clientId || ''}
              onChange={(e) => onClient(e.target.value || null)}
              className="flex-1 bg-white/5 border border-border rounded-xl px-3 py-2.5 text-sm text-foreground focus:outline-none focus:border-gold/50"
            >
              <option value="" className="bg-background">— Sin ficha (escribir a mano) —</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id} className="bg-background">
                  {c.name || 'Sin nombre'}{c.sector ? ` · ${c.sector}` : ''}
                </option>
              ))}
            </select>
            <Link
              href={clientId ? `/dashboard/clients?id=${clientId}` : '/dashboard/clients'}
              className="glass-card text-xs px-3 rounded-xl hover:bg-white/[0.04] transition flex items-center gap-1.5"
            >
              <ScrollText className="w-3.5 h-3.5 text-gold" /> {clientId ? 'Ficha' : 'Clientes'}
            </Link>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="text-xs text-muted-foreground mb-1 block">Negocio / Cliente</label>
            <input
              value={businessName}
              onChange={(e) => onBusinessName(e.target.value)}
              placeholder="p. ej. Ca Pepa Teresa"
              className="w-full bg-white/5 border border-border rounded-xl px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-gold/50"
            />
          </div>
          <div>
            <label className="text-xs text-muted-foreground mb-1 block">Tipo (opcional)</label>
            <input
              value={businessType}
              onChange={(e) => onBusinessType(e.target.value)}
              placeholder="p. ej. Restaurante / Inmobiliaria"
              className="w-full bg-white/5 border border-border rounded-xl px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-gold/50"
            />
          </div>
        </div>
        <div>
          <label className="text-xs text-muted-foreground mb-1 flex items-center gap-1.5">
            <Link2 className="w-3 h-3" /> URL del preview (opcional)
          </label>
          <input
            value={previewUrl}
            onChange={(e) => onPreviewUrl(e.target.value)}
            placeholder="https://preview..."
            className="w-full bg-white/5 border border-border rounded-xl px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-gold/50"
          />
        </div>

        {client?.prep && <PrepCheatSheet client={client} />}

        <div className="flex items-center gap-3 pt-1">
          <button
            onClick={onStart}
            disabled={!businessName.trim()}
            className="gold-gradient text-primary-foreground font-semibold px-5 py-2.5 rounded-xl hover:opacity-90 transition flex items-center gap-2 text-sm gold-glow disabled:opacity-40"
          >
            Empezar reunión ({active.label}) <ArrowRight className="w-4 h-4" />
          </button>
          <button
            onClick={onManual}
            className="glass-card text-sm px-4 py-2.5 rounded-xl hover:bg-white/[0.04] transition"
          >
            Modo manual
          </button>
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Live: objective tracker — the conversion engine
// ---------------------------------------------------------------------------
export function ObjectiveTracker({ mode, covered }: { mode: MeetingMode; covered: string[] }) {
  const total = mode.objectives.length
  const done = mode.objectives.filter((o) => covered.includes(o.id)).length
  const pct = total ? Math.round((done / total) * 100) : 0

  return (
    <div className="glass-card rounded-2xl p-4 border-gold/10">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Target className="w-3.5 h-3.5 text-gold" />
          <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            Objetivos · {mode.label}
          </span>
        </div>
        <span className="text-xs font-semibold text-gold">{done}/{total}</span>
      </div>

      <div className="h-1.5 rounded-full bg-white/5 overflow-hidden mb-3">
        <motion.div
          className="h-full rounded-full gold-gradient"
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.5 }}
        />
      </div>

      <div className="space-y-1.5">
        {mode.objectives.map((o, i) => {
          const ok = covered.includes(o.id)
          const prev = mode.objectives[i - 1]
          const phaseHeader = o.phase && o.phase !== prev?.phase && (mode.phases?.length || 0) > 1
            ? CALL_PHASES.find((p) => p.id === o.phase)
            : undefined
          return (
            <div key={o.id}>
            {phaseHeader && (
              <p className={`text-[10px] uppercase tracking-wider text-muted-foreground/50 ${i > 0 ? 'pt-2' : ''} pb-1`}>
                {phaseHeader.label}
              </p>
            )}
            <div className="flex items-start gap-2.5" title={o.hint}>
              <div className={`w-4 h-4 rounded-full border flex items-center justify-center flex-shrink-0 mt-0.5 transition ${
                ok ? 'bg-gold border-gold' : 'border-border'
              }`}>
                {ok && <Check className="w-2.5 h-2.5 text-primary-foreground" />}
              </div>
              <span className={`text-xs leading-relaxed ${ok ? 'text-muted-foreground/50 line-through' : 'text-foreground'}`}>
                {o.label}
              </span>
            </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Live: the single next-best-move nudge
// ---------------------------------------------------------------------------
export function NextMoveCard({ move }: { move: string }) {
  if (!move) return null
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass-card rounded-2xl p-4 border-gold/30 bg-gold/[0.04]"
    >
      <div className="flex items-center gap-2 mb-1.5">
        <Compass className="w-3.5 h-3.5 text-gold" />
        <span className="text-[10px] font-bold text-gold uppercase tracking-wider">Siguiente paso</span>
      </div>
      <p className="text-sm font-medium leading-relaxed">{move}</p>
    </motion.div>
  )
}

// ---------------------------------------------------------------------------
// Prepared cheat sheet for the selected client (from /dashboard/clients → "Preparar")
// ---------------------------------------------------------------------------
export function PrepCheatSheet({ client, compact = false }: { client: Client; compact?: boolean }) {
  const prep = client.prep
  if (!prep) return null
  return (
    <div className="rounded-xl border border-gold/20 bg-gold/[0.03] p-4 space-y-3">
      <div className="flex items-center gap-2">
        <ScrollText className="w-3.5 h-3.5 text-gold" />
        <span className="text-[10px] font-bold text-gold uppercase tracking-wider">Chuleta · {client.name}</span>
      </div>
      {prep.opener && !compact && (
        <div>
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground/60 mb-1">Apertura</p>
          <p className="text-sm leading-relaxed">{prep.opener}</p>
        </div>
      )}
      {prep.questions.length > 0 && (
        <div>
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground/60 mb-1">Preguntas clave</p>
          <ol className="space-y-1.5">
            {prep.questions.slice(0, compact ? 5 : 9).map((q, i) => (
              <li key={i} className="text-xs leading-relaxed flex gap-2">
                <span className="text-gold font-semibold">{i + 1}.</span>
                <span>{q.q}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
      {!compact && prep.avoid.length > 0 && (
        <p className="text-[11px] text-red-300/80">No decir: {prep.avoid.join(' · ')}</p>
      )}
    </div>
  )
}
