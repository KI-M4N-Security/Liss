'use client'

import { Suspense, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { motion } from 'framer-motion'
import {
  Plus, Search, Trash2, Sparkles, Play, Quote, X, Users, CalendarCheck, ShieldAlert, Gem, FileText, Copy, Check,
} from 'lucide-react'
import Link from 'next/link'
import { TwinShotCard } from '@/components/twinshot/TwinShotCard'
import { toast } from 'sonner'
import { useClientStore, newClient, STAGES, type Client, type ClientPrep, type MeetingFacts } from '@/stores/clientStore'
import { useCallStore } from '@/stores/callStore'
import { getMode, type MeetingModeId } from '@/lib/modes'
import { llmHeaders, salesContextPayload } from '@/lib/llmClient'
import { loadSolutions, type Solution } from '@/lib/solutions'
import { threeDReady } from '@/lib/salesMethod'
import { ThreeDPanel } from '@/components/call/LiveCoach'

const TARGET_LABELS: Record<string, string> = {
  contexto: 'Contexto', dolor: 'Dolor', dinero: 'Dinero', deseo: 'Deseo', decisor: 'Decisor', urgencia: 'Urgencia',
}

const FIELDS: [keyof Client, string, string][] = [
  ['name', 'Negocio', 'Ca Pepa Teresa'],
  ['sector', 'Sector', 'Restaurante / Inmobiliaria'],
  ['contact', 'Contacto', 'Nombre de la persona'],
  ['role', 'Cargo', 'Dueña, socio, gerente…'],
  ['web', 'Web', 'https://…'],
  ['stack', 'Plataforma actual', 'Wix, plantilla de portal, WordPress, nada…'],
  ['size', 'Tamaño', 'Personas, locales, nº de propiedades…'],
  ['location', 'Zona', 'Dénia, Jávea…'],
  ['source', 'Origen', 'Visita, Calendly, referido…'],
]

function ClientsInner() {
  const router = useRouter()
  const params = useSearchParams()
  const { clients, add, update, remove } = useClientStore()
  const [selectedId, setSelectedId] = useState<string | null>(params.get('id'))
  const [query, setQuery] = useState('')
  // dashboard pages render client-side only (behind AuthGuard), so localStorage is safe here
  const [catalog] = useState<Solution[]>(() => loadSolutions())

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return clients.filter((c) => !q || `${c.name} ${c.sector} ${c.contact}`.toLowerCase().includes(q))
  }, [clients, query])

  const selected = clients.find((c) => c.id === selectedId) || null

  function handleNew() {
    const c = newClient({ name: 'Nuevo cliente' })
    add(c)
    setSelectedId(c.id)
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Clientes</h1>
          <p className="text-muted-foreground text-sm mt-1">La ficha de cada cliente y la preparación de cada reunión</p>
        </div>
        <button onClick={handleNew}
          className="gold-gradient text-primary-foreground font-semibold px-4 py-2.5 rounded-xl text-sm flex items-center gap-2">
          <Plus className="w-4 h-4" /> Nuevo cliente
        </button>
      </div>

      <div className="grid lg:grid-cols-[280px_1fr] gap-6">
        <div className="space-y-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar…"
              className="w-full bg-white/5 border border-border rounded-xl py-2.5 pl-9 pr-3 text-sm focus:outline-none focus:border-gold/50" />
          </div>
          <div className="space-y-2">
            {filtered.map((c) => {
              const ready = threeDReady(c.threeD)
              return (
                <button key={c.id} onClick={() => setSelectedId(c.id)}
                  className={`w-full text-left glass-card rounded-xl p-3 border transition ${c.id === selectedId ? 'border-gold/40 bg-gold/[0.04]' : 'border-transparent hover:bg-white/[0.03]'}`}>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium truncate">{c.name || 'Sin nombre'}</p>
                    {ready && <span className="text-[9px] font-bold text-green-400 uppercase">3D</span>}
                  </div>
                  <p className="text-[11px] text-muted-foreground truncate">
                    {STAGES.find((s) => s.id === c.stage)?.label}{c.sector ? ` · ${c.sector}` : ''}{c.prep ? ' · preparada' : ''}
                  </p>
                </button>
              )
            })}
            {filtered.length === 0 && <p className="text-xs text-muted-foreground p-3">Sin clientes.</p>}
          </div>
        </div>

        {selected ? (
          <ClientDossier
            key={selected.id}
            client={selected}
            catalog={catalog}
            onChange={(patch) => update(selected.id, patch)}
            onDelete={() => {
              if (!window.confirm(`¿Borrar la ficha de ${selected.name}? No se puede deshacer.`)) return
              remove(selected.id)
              setSelectedId(null)
            }}
            onStart={(modeId) => {
              const st = useCallStore.getState()
              st.reset()
              st.setMode(modeId)
              st.setClientId(selected.id)
              st.setBusinessName(selected.name)
              st.setBusinessType(selected.sector)
              if (selected.web) st.setPreviewUrl(selected.web)
              router.push('/dashboard/call')
            }}
          />
        ) : (
          <div className="glass-card rounded-2xl p-12 text-center">
            <Users className="w-10 h-10 text-muted-foreground/30 mx-auto mb-3" />
            <p className="text-sm text-muted-foreground">Elige un cliente o crea uno nuevo.</p>
          </div>
        )}
      </div>
    </div>
  )
}

function ClientDossier({ client, catalog, onChange, onDelete, onStart }: {
  client: Client
  catalog: Solution[]
  onChange: (patch: Partial<Client>) => void
  onDelete: () => void
  onStart: (mode: MeetingModeId) => void
}) {
  const suggestedMode: MeetingModeId = client.stage === 'propuesta' || threeDReady(client.threeD) ? 'cierre' : 'validar'
  const [prepMode, setPrepMode] = useState<MeetingModeId>(suggestedMode)
  const [preparing, setPreparing] = useState(false)

  async function prepare() {
    setPreparing(true)
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: llmHeaders(),
        body: JSON.stringify({ action: 'prep_client', mode: prepMode, ctx: salesContextPayload(client.id) }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Error')
      onChange({ prep: data as ClientPrep, ...(data.fitSolutionId ? { recommendedSolutionId: data.fitSolutionId } : {}) })
      toast.success('Reunión preparada')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo preparar')
    }
    setPreparing(false)
  }

  const prep = client.prep
  const fit = prep?.fitSolutionId ? catalog.find((s) => s.id === prep.fitSolutionId) : undefined

  return (
    <div className="space-y-5">
      {client.twinshot && <TwinShotCard t={client.twinshot} />}
      {/* Prep: the striking questions */}
      <div className="glass-card rounded-2xl p-5 border-gold/20 space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h2 className="font-semibold">Preparar la reunión</h2>
            <p className="text-xs text-muted-foreground">Liss cruza la ficha con tu catálogo y tu método.</p>
          </div>
          <div className="flex items-center gap-2">
            {(['validar', 'cierre'] as MeetingModeId[]).map((m) => (
              <button key={m} onClick={() => setPrepMode(m)}
                className={`text-xs px-3 py-1.5 rounded-lg border transition ${prepMode === m ? 'border-gold/50 text-gold bg-gold/5' : 'border-border text-muted-foreground'}`}>
                {getMode(m).label}
              </button>
            ))}
            <button onClick={prepare} disabled={preparing || !client.name.trim()}
              className="gold-gradient text-primary-foreground font-semibold px-4 py-2 rounded-xl text-sm flex items-center gap-2 disabled:opacity-50">
              {preparing
                ? <><div className="w-4 h-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" /> Preparando…</>
                : <><Sparkles className="w-4 h-4" /> {prep ? 'Volver a preparar' : 'Preparar'}</>}
            </button>
          </div>
        </div>

        {prep ? (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4">
            {prep.opener && (
              <div className="rounded-xl bg-white/[0.03] p-3">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground/60 mb-1">Apertura y marco</p>
                <p className="text-sm leading-relaxed">{prep.opener}</p>
              </div>
            )}
            <div>
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground/60 mb-2">Las preguntas</p>
              {prep.questions.length === 0 && (
                <p className="text-xs text-muted-foreground">
                  {prep.source === 'twinshot'
                    ? 'Preparado con el dossier de TwinShot. Pulsa «Volver a preparar» y Liss escribe las preguntas a partir de él.'
                    : 'Sin preguntas todavía.'}
                </p>
              )}
              <ol className="space-y-2.5">
                {prep.questions.map((q, i) => (
                  <li key={i} className="flex gap-3">
                    <span className="text-gold font-semibold text-sm w-4 flex-shrink-0">{i + 1}</span>
                    <div>
                      <p className="text-sm font-medium leading-snug">{q.q}</p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        {TARGET_LABELS[q.target] && <span className="text-gold/80 mr-1.5">{TARGET_LABELS[q.target]}</span>}
                        {q.why}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
            <div className="grid sm:grid-cols-3 gap-2">
              {(['dolor', 'dinero', 'deseo'] as const).map((k) => (
                <div key={k} className="glass-card rounded-xl p-3">
                  <p className="text-[10px] text-gold uppercase tracking-wider mb-0.5">Hipótesis · {k}</p>
                  <p className="text-xs text-muted-foreground leading-relaxed">{prep.hypothesis[k] || '—'}</p>
                </div>
              ))}
            </div>
            <div className="grid sm:grid-cols-2 gap-2">
              <div className="glass-card rounded-xl p-3">
                <p className="text-[10px] text-gold uppercase tracking-wider mb-1 flex items-center gap-1"><Gem className="w-3 h-3" /> Solución probable</p>
                <p className="text-sm font-medium">{fit?.name || prep.fitSolutionId || (prep.source === 'twinshot' ? 'Escalera de TwinShot' : '—')}</p>
                {prep.fitWhy && <p className="text-xs text-muted-foreground mt-0.5">{prep.fitWhy}</p>}
                {prep.valueProof && <p className="text-xs mt-2"><span className="text-gold">Demuéstralo:</span> {prep.valueProof}</p>}
              </div>
              <div className="glass-card rounded-xl p-3 space-y-2">
                {prep.reinforce.length > 0 && (
                  <div>
                    <p className="text-[10px] text-gold uppercase tracking-wider mb-0.5">Refuerza</p>
                    {prep.reinforce.map((r, i) => <p key={i} className="text-xs text-muted-foreground">• {r}</p>)}
                  </div>
                )}
                {prep.avoid.length > 0 && (
                  <div>
                    <p className="text-[10px] text-red-400 uppercase tracking-wider mb-0.5 flex items-center gap-1"><ShieldAlert className="w-3 h-3" /> No decir</p>
                    {prep.avoid.map((r, i) => <p key={i} className="text-xs text-muted-foreground">• {r}</p>)}
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        ) : (
          <p className="text-xs text-muted-foreground">
            Rellena lo que sepas (y pega las respuestas de Calendly). Cuanto más concreta la ficha, más afiladas las preguntas.
          </p>
        )}

        <div className="flex items-center gap-2 pt-1">
          <button onClick={() => onStart(prepMode)}
            className="glass-card border-gold/30 text-sm px-4 py-2.5 rounded-xl hover:bg-white/[0.04] transition flex items-center gap-2">
            <Play className="w-4 h-4 text-gold" /> Empezar reunión de {getMode(prepMode).label.toLowerCase()}
          </button>
          <Link href={`/propuesta/${encodeURIComponent(client.id)}`}
            className="glass-card text-sm px-4 py-2.5 rounded-xl hover:bg-white/[0.04] transition flex items-center gap-2">
            <FileText className="w-4 h-4 text-gold" /> {client.proposalDoc ? 'Ver propuesta' : 'Crear propuesta'}
          </Link>
        </div>
      </div>

      {client.lastMeeting && <LastMeetingCard m={client.lastMeeting} />}

      {client.threeD && <ThreeDPanel threeD={client.threeD} />}

      {/* Dossier */}
      <div className="glass-card rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Ficha</h2>
          <div className="flex items-center gap-2">
            <select value={client.stage} onChange={(e) => onChange({ stage: e.target.value as Client['stage'] })}
              className="bg-white/5 border border-border rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:border-gold/50">
              {STAGES.map((s) => <option key={s.id} value={s.id} className="bg-background">{s.label}</option>)}
            </select>
            <button onClick={onDelete} className="text-muted-foreground/50 hover:text-destructive transition p-1.5" title="Borrar ficha">
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="grid sm:grid-cols-3 gap-3">
          {FIELDS.map(([key, label, ph]) => (
            <div key={key}>
              <label className="text-[11px] text-muted-foreground mb-1 block">{label}</label>
              <input value={String(client[key] ?? '')} placeholder={ph}
                onChange={(e) => onChange({ [key]: e.target.value } as Partial<Client>)}
                className="w-full bg-white/5 border border-border rounded-lg px-2.5 py-2 text-sm focus:outline-none focus:border-gold/50 placeholder:text-muted-foreground/40" />
            </div>
          ))}
        </div>
        <div>
          <label className="text-[11px] text-muted-foreground mb-1 flex items-center gap-1.5">
            <CalendarCheck className="w-3 h-3" /> Respuestas de Calendly
          </label>
          <textarea value={client.calendly} onChange={(e) => onChange({ calendly: e.target.value })}
            placeholder="Pega aquí las respuestas del formulario de reserva (las preguntas están en Método → Calendly)."
            className="w-full bg-white/5 border border-border rounded-lg p-2.5 text-sm h-24 resize-none focus:outline-none focus:border-gold/50 placeholder:text-muted-foreground/40" />
        </div>
        <div>
          <label className="text-[11px] text-muted-foreground mb-1 block">Notas (lo que viste en su web, Google, la visita…)</label>
          <textarea value={client.notes} onChange={(e) => onChange({ notes: e.target.value })}
            className="w-full bg-white/5 border border-border rounded-lg p-2.5 text-sm h-24 resize-none focus:outline-none focus:border-gold/50" />
        </div>
      </div>

      {/* Their words */}
      <div className="glass-card rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-1">
          <Quote className="w-4 h-4 text-gold" />
          <h2 className="font-semibold">Sus palabras</h2>
        </div>
        <p className="text-xs text-muted-foreground mb-3">Expresiones literales del cliente que Liss capta en cada reunión. Úsalas al presentar.</p>
        {client.vocabulary.length === 0 ? (
          <p className="text-xs text-muted-foreground/50">Aún no hay. Se llenan solas durante las reuniones.</p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {client.vocabulary.map((v) => (
              <span key={v} className="text-xs pl-2 pr-1 py-1 rounded-lg bg-white/5 border border-border/50 flex items-center gap-1">
                “{v}”
                <button onClick={() => onChange({ vocabulary: client.vocabulary.filter((x) => x !== v) })} className="text-muted-foreground/50 hover:text-foreground">
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {client.history.length > 0 && (
        <div className="glass-card rounded-2xl p-5">
          <h2 className="font-semibold mb-3">Historial</h2>
          <div className="space-y-2">
            {client.history.map((h, i) => (
              <div key={i} className="text-xs border-l-2 border-gold/30 pl-3">
                <p className="text-muted-foreground">
                  {new Date(h.date).toLocaleDateString('es-ES')} · {h.mode}{h.verdict ? ` · ${h.verdict}` : ''}
                </p>
                <p className="mt-0.5">{h.summary}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

/** What the last meeting left on the table — written automatically when the call ended. */
function LastMeetingCard({ m }: { m: MeetingFacts }) {
  const [copied, setCopied] = useState(false)
  const rows: [string, string | undefined][] = [
    ['Quedamos en', m.nextStep],
    ['Decide', m.decisores],
  ]
  return (
    <div className="glass-card rounded-2xl p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">Lo que dejó la última reunión</h2>
        <span className="text-[11px] text-muted-foreground">
          {new Date(m.date).toLocaleDateString('es-ES')} · {m.mode}{m.verdict ? ` · ${m.verdict}` : ''}
        </span>
      </div>
      {(m.situationA || m.situationB) && (
        <div className="grid sm:grid-cols-2 gap-2">
          <div className="rounded-xl bg-white/[0.03] border border-border/50 p-3">
            <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-0.5">A · Hoy</p>
            <p className="text-sm">{m.situationA || '—'}</p>
          </div>
          <div className="rounded-xl bg-white/[0.03] border border-gold/20 p-3">
            <p className="text-[10px] text-gold uppercase tracking-wider mb-0.5">B · Lo que quiere</p>
            <p className="text-sm">{m.situationB || '—'}</p>
          </div>
        </div>
      )}
      <div className="grid sm:grid-cols-2 gap-x-6 gap-y-2">
        {rows.filter(([, v]) => v).map(([k, v]) => (
          <div key={k}>
            <p className="text-[10px] text-muted-foreground uppercase tracking-wider">{k}</p>
            <p className="text-sm">{v}</p>
          </div>
        ))}
        {m.objections.length > 0 && (
          <div>
            <p className="text-[10px] text-destructive uppercase tracking-wider">Dudas que puso</p>
            {m.objections.map((o, i) => <p key={i} className="text-sm">• {o}</p>)}
          </div>
        )}
        {m.promised.length > 0 && (
          <div>
            <p className="text-[10px] text-gold uppercase tracking-wider">Prometiste</p>
            {m.promised.map((o, i) => <p key={i} className="text-sm">• {o}</p>)}
          </div>
        )}
      </div>
      {m.followUp && (
        <div className="rounded-xl bg-white/[0.03] border border-border/50 p-3">
          <div className="flex items-center justify-between mb-1">
            <p className="text-[10px] text-gold uppercase tracking-wider">Mensaje de seguimiento</p>
            <button
              onClick={() => { void navigator.clipboard.writeText(m.followUp || ''); setCopied(true); setTimeout(() => setCopied(false), 2000) }}
              className="text-[11px] text-muted-foreground hover:text-foreground flex items-center gap-1">
              {copied ? <Check className="w-3 h-3 text-green-400" /> : <Copy className="w-3 h-3" />} {copied ? 'Copiado' : 'Copiar'}
            </button>
          </div>
          <p className="text-sm text-muted-foreground whitespace-pre-line">{m.followUp}</p>
        </div>
      )}
      <p className="text-[11px] text-muted-foreground/60">Liss lo usa al preparar la siguiente reunión y en la propuesta.</p>
    </div>
  )
}

export default function ClientsPage() {
  return (
    <Suspense fallback={null}>
      <ClientsInner />
    </Suspense>
  )
}
