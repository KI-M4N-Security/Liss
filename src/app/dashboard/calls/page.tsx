'use client'

import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import Link from 'next/link'
import { Phone, Calendar, Clock, ChevronRight, Trash2, Sparkles, Copy, Check, FileText, User, Send } from 'lucide-react'
import { authHeaders, clientIdByName, recapAndFile } from '@/lib/callMemory'
import { reportCall } from '@/lib/twinshotSync'
import type { TwinShotReportStatus } from '@/lib/twinshot'
import { TwinShotStatusLine } from '@/components/call/TwinShotReport'
import { useClientStore } from '@/stores/clientStore'
import { getMode } from '@/lib/modes'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/components/providers'
import { toast } from 'sonner'

interface CallRow {
  id: string
  user_id: string
  investor_name: string | null
  investor_firm: string | null
  status: string
  duration_seconds: number | null
  recorded: boolean
  summary: string | null
  created_at: string
  transcript?: string | null
  meeting_type?: string | null
  business_name?: string | null
  recap?: { type?: string; data?: Record<string, unknown>; clientId?: string; mode?: string; twinshot?: TwinShotReportStatus | null } | null
}

const VERDICT: Record<string, string> = {
  PROPUESTA: 'text-green-400 border-green-500/30 bg-green-500/10',
  NUTRIR: 'text-yellow-400 border-yellow-500/30 bg-yellow-500/10',
  DESCARTAR: 'text-red-400 border-red-500/30 bg-red-500/10',
  cerrado: 'text-green-400 border-green-500/30 bg-green-500/10',
}

function list(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !!x.trim()) : []
}

function text(v: unknown): string {
  return typeof v === 'string' ? v : ''
}

/** The meeting's result, as saved when it ended. */
function RecapSnapshot({ recap }: { recap: NonNullable<CallRow['recap']> }) {
  const d = recap.data || {}
  const verdict = text(d.verdict) || text(d.outcome)
  const threeD = (d.threeD && typeof d.threeD === 'object' ? d.threeD : null) as Record<string, { level?: number; evidence?: string }> | null
  const objections = [...list(d.objections), ...list(d.openObjections)]
  const promised = list(d.promised)
  return (
    <div className="space-y-3">
      {verdict && (
        <span className={`inline-block text-xs font-semibold px-2.5 py-1 rounded-lg border ${VERDICT[verdict] || 'text-muted-foreground border-border'}`}>{verdict}</span>
      )}
      {text(d.summary) && <p className="text-sm text-muted-foreground leading-relaxed">{text(d.summary)}</p>}
      {(text(d.situationA) || text(d.situationB)) && (
        <div className="grid sm:grid-cols-2 gap-2">
          <div className="rounded-xl bg-white/[0.03] border border-border/50 p-3">
            <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-0.5">A · Hoy</p>
            <p className="text-sm">{text(d.situationA) || '—'}</p>
          </div>
          <div className="rounded-xl bg-white/[0.03] border border-gold/20 p-3">
            <p className="text-[10px] text-gold uppercase tracking-wider mb-0.5">B · Lo que quiere</p>
            <p className="text-sm">{text(d.situationB) || '—'}</p>
          </div>
        </div>
      )}
      {threeD && (
        <div className="grid grid-cols-3 gap-2">
          {(['dolor', 'dinero', 'deseo'] as const).map((k) => (
            <div key={k} className="rounded-xl bg-white/[0.03] border border-border/50 p-2.5">
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{k} · {threeD[k]?.level ?? 0}/3</p>
              {threeD[k]?.evidence && <p className="text-xs mt-0.5 line-clamp-3">«{threeD[k]?.evidence}»</p>}
            </div>
          ))}
        </div>
      )}
      <div className="grid sm:grid-cols-2 gap-x-6 gap-y-2">
        {text(d.nextStep) && (
          <div><p className="text-[10px] text-gold uppercase tracking-wider">Siguiente paso</p><p className="text-sm">{text(d.nextStep)}</p></div>
        )}
        {text(d.decisores) && (
          <div><p className="text-[10px] text-muted-foreground uppercase tracking-wider">Decide</p><p className="text-sm">{text(d.decisores)}</p></div>
        )}
        {objections.length > 0 && (
          <div><p className="text-[10px] text-destructive uppercase tracking-wider">Dudas</p>{objections.map((o, i) => <p key={i} className="text-sm">• {o}</p>)}</div>
        )}
        {promised.length > 0 && (
          <div><p className="text-[10px] text-gold uppercase tracking-wider">Prometido</p>{promised.map((o, i) => <p key={i} className="text-sm">• {o}</p>)}</div>
        )}
      </div>
      {text(d.followUpMessage) && <CopyBlock label="Mensaje de seguimiento" value={text(d.followUpMessage)} />}
    </div>
  )
}

function CopyBlock({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="rounded-xl bg-white/[0.03] border border-border/50 p-3">
      <div className="flex items-center justify-between mb-1">
        <p className="text-[10px] text-gold uppercase tracking-wider">{label}</p>
        <button onClick={() => { void navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 2000) }}
          className="text-[11px] text-muted-foreground hover:text-foreground flex items-center gap-1">
          {copied ? <Check className="w-3 h-3 text-green-400" /> : <Copy className="w-3 h-3" />} {copied ? 'Copiado' : 'Copiar'}
        </button>
      </div>
      <p className="text-sm text-muted-foreground whitespace-pre-line">{value}</p>
    </div>
  )
}

/** Who said what, as bubbles. Old calls without speaker labels show as plain text. */
function TranscriptView({ transcript }: { transcript: string }) {
  const lines = transcript.split('\n').map((l) => l.trim()).filter(Boolean)
  const labelled = lines.filter((l) => /^(Fran|Cliente):/.test(l)).length > lines.length / 2
  return (
    <div className="max-h-96 overflow-y-auto space-y-1.5 pr-1">
      {labelled ? lines.map((l, i) => {
        const fran = l.startsWith('Fran:')
        return (
          <div key={i} className={`flex ${fran ? 'justify-end' : 'justify-start'}`}>
            <p className={`text-sm rounded-xl px-3 py-1.5 max-w-[85%] ${fran ? 'bg-gold/10 text-foreground' : 'bg-white/[0.05] text-muted-foreground'}`}>
              {l.replace(/^(Fran|Cliente):\s*/, '')}
            </p>
          </div>
        )
      }) : <p className="text-sm text-muted-foreground whitespace-pre-line">{transcript}</p>}
    </div>
  )
}

function CallDetail({ call, userId, onRecap }: { call: CallRow; userId?: string; onRecap: (recap: NonNullable<CallRow['recap']>, summary?: string) => void }) {
  const [busy, setBusy] = useState(false)
  const [showTranscript, setShowTranscript] = useState(!call.recap?.type)
  const mode = getMode(call.meeting_type || undefined)
  const isSales = mode.recapType !== 'investor'
  const name = call.business_name || call.investor_name || 'Cliente'
  const clientId = call.recap?.clientId || clientIdByName(name)
  const transcript = call.transcript || ''

  const twinshotId = useClientStore((s) => (clientId ? s.clients.find((c) => c.id === clientId)?.twinshotId : undefined))
  const [sending, setSending] = useState(false)

  /** Same call_id every time, so TwinShot keeps one record per call however often it's sent. */
  async function resend() {
    setSending(true)
    const status = await reportCall({
      clientId,
      callId: call.id,
      recap: call.recap?.type ? { type: call.recap.type, data: call.recap.data } : null,
      conversation: transcript,
      at: new Date(call.created_at),
    })
    if (status) {
      const recapWithStatus = { ...(call.recap || {}), clientId: clientId || undefined, twinshot: status }
      onRecap(recapWithStatus)
      void authHeaders(userId).then((headers) =>
        fetch(`/api/calls/${call.id}`, { method: 'PATCH', headers, body: JSON.stringify({ recap: recapWithStatus }) }).catch(() => {}),
      )
      if (status.ok) toast.success('Enviado a TwinShot')
      else toast.error(status.error || 'No llegó a TwinShot')
    }
    setSending(false)
  }

  async function recap() {
    setBusy(true)
    try {
      const r = await recapAndFile({ userId, callId: call.id, modeId: mode.id, conversation: transcript, clientId, clientName: name })
      onRecap({ type: r.type, data: r.data, clientId: r.clientId, twinshot: r.twinshot }, typeof r.data.summary === 'string' ? r.data.summary : undefined)
      toast.success('Resultado guardado en la reunión y en la ficha del cliente')
    } catch {
      toast.error('No se pudo sacar el resultado. Revisa que el modelo esté listo.')
    }
    setBusy(false)
  }

  return (
    <div className="border-t border-border/50 mt-4 pt-4 space-y-4" onClick={(e) => e.stopPropagation()}>
      {call.recap?.type ? <RecapSnapshot recap={call.recap} /> : (
        <p className="text-xs text-muted-foreground">
          {transcript.trim() ? 'Esta reunión aún no tiene resultado.' : 'Esta reunión no tiene transcripción guardada.'}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {isSales && transcript.trim().length > 40 && (
          <button onClick={recap} disabled={busy}
            className={`${call.recap?.type ? 'glass-card' : 'gold-gradient text-primary-foreground font-semibold'} text-xs px-3 py-2 rounded-xl flex items-center gap-1.5 disabled:opacity-60`}>
            <Sparkles className={`w-3.5 h-3.5 ${busy ? 'animate-pulse' : ''}`} />
            {busy ? 'Leyendo la reunión…' : call.recap?.type ? 'Rehacer resultado' : 'Sacar resultado'}
          </button>
        )}
        {clientId && (
          <>
            <Link href={`/dashboard/clients?id=${encodeURIComponent(clientId)}`} className="glass-card text-xs px-3 py-2 rounded-xl flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-gold" /> Ficha del cliente
            </Link>
            <Link href={`/propuesta/${encodeURIComponent(clientId)}`} className="glass-card text-xs px-3 py-2 rounded-xl flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-gold" /> Propuesta
            </Link>
          </>
        )}
        {twinshotId && (
          <button onClick={resend} disabled={sending} className="glass-card text-xs px-3 py-2 rounded-xl flex items-center gap-1.5 disabled:opacity-60">
            <Send className={`w-3.5 h-3.5 text-gold ${sending ? 'animate-pulse' : ''}`} /> {call.recap?.twinshot ? 'Reenviar a TwinShot' : 'Enviar a TwinShot'}
          </button>
        )}
        {call.recap?.twinshot && <TwinShotStatusLine status={call.recap.twinshot} />}
        {transcript.trim() && (
          <button onClick={() => setShowTranscript((v) => !v)} className="text-xs text-muted-foreground hover:text-foreground px-2 py-2 ml-auto">
            {showTranscript ? 'Ocultar transcripción' : 'Ver transcripción'}
          </button>
        )}
      </div>
      {showTranscript && transcript.trim() && <TranscriptView transcript={transcript} />}
    </div>
  )
}

export default function CallsPage() {
  const { user } = useAuth()
  const [calls, setCalls] = useState<CallRow[]>([])
  const [now] = useState(() => Date.now())
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)

  useEffect(() => {
    if (!user) return
    supabase
      .from('calls')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .then(({ data }) => {
        if (data) setCalls(data as CallRow[])
      })
  }, [user])

  async function handleDelete(id: string) {
    const session = await supabase.auth.getSession()
    const token = session.data.session?.access_token
    const res = await fetch(`/api/calls/${id}`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    })
    if (res.ok) {
      setCalls((prev) => prev.filter((c) => c.id !== id))
      toast.success('Reunión eliminada')
    } else {
      toast.error('No se pudo eliminar')
    }
    setConfirmDelete(null)
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Historial</h1>
        <p className="text-muted-foreground text-sm mt-1">Tus reuniones, su transcripción y el resultado de cada una</p>
      </div>

      {calls.length === 0 ? (
        <div className="glass-card rounded-2xl p-12 text-center">
          <Phone className="w-10 h-10 text-muted-foreground/30 mx-auto mb-3" />
          <p className="text-muted-foreground text-sm">Aún no hay reuniones. Empieza una (o prueba el modo manual) y aparecerá aquí.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {calls.map((call, i) => (
            <motion.div
              key={call.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              className={`glass-card rounded-xl p-5 group cursor-pointer ${openId === call.id ? 'border-gold/30' : ''}`}
              onClick={() => setOpenId((v) => (v === call.id ? null : call.id))}
            >
              <div className="flex items-center justify-between">
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-gold/10 flex items-center justify-center flex-shrink-0">
                  <Phone className="w-4 h-4 text-gold" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <p className="text-sm font-medium truncate">
                      {call.investor_name || 'Reunión'}
                    </p>
                    {call.investor_firm && (
                      <span className="text-xs text-muted-foreground/60">{call.investor_firm}</span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 text-xs text-muted-foreground/60">
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {new Date(call.created_at).toLocaleDateString()}
                    </span>
                    {call.duration_seconds && (
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {Math.floor(call.duration_seconds / 60)}m
                      </span>
                    )}
                    <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-medium ${
                      call.status === 'completed' ? 'bg-green-500/10 text-green-400' :
                      call.status === 'live' ? 'bg-gold/10 text-gold' :
                      'bg-muted/10 text-muted-foreground'
                    }`}>
                      {call.status === 'completed'
                        ? 'cerrada'
                        : call.status === 'live' && now - new Date(call.created_at).getTime() > 3 * 3600_000
                          ? 'sin cerrar'
                          : call.status === 'live' ? 'en directo' : call.status}
                    </span>
                  </div>
                  {call.summary && (
                    <p className="text-xs text-muted-foreground/80 mt-1.5 line-clamp-1">{call.summary}</p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {confirmDelete === call.id ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={(e) => { e.stopPropagation(); void handleDelete(call.id) }}
                      className="text-[10px] bg-destructive/20 text-destructive px-2 py-1 rounded-lg hover:bg-destructive/30 transition font-medium"
                    >
                      Eliminar
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); setConfirmDelete(null) }}
                      className="text-[10px] text-muted-foreground/60 hover:text-muted-foreground px-2 py-1 rounded-lg transition"
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={(e) => { e.stopPropagation(); setConfirmDelete(call.id) }}
                    className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg text-muted-foreground/30 hover:text-destructive hover:bg-destructive/10 transition-all"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
                <ChevronRight className={`w-4 h-4 text-muted-foreground/30 group-hover:text-muted-foreground transition ${openId === call.id ? 'rotate-90' : ''}`} />
              </div>
              </div>
              {openId === call.id && (
                <CallDetail
                  call={call}
                  userId={user?.id}
                  onRecap={(recap, summary) => setCalls((prev) => prev.map((c) => (c.id === call.id ? { ...c, recap, summary: summary ?? c.summary } : c)))}
                />
              )}
            </motion.div>
          ))}
        </div>
      )}
    </div>
  )
}
