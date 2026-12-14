'use client'

import { useState } from 'react'
import { BookOpen, Puzzle, CalendarCheck, Plus, Save, Check, Copy, Trash2, RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import { CALL_PHASES, THREE_D, METHOD_RULES } from '@/lib/salesMethod'
import { DEFAULT_SOLUTIONS, loadSolutions, saveSolutions, newSolution, type Solution } from '@/lib/solutions'
import { CALENDLY_QUESTIONS, calendlyQuestionsAsText } from '@/lib/intake'

type Tab = 'metodo' | 'soluciones' | 'calendly'

const TABS: { id: Tab; label: string; icon: typeof BookOpen }[] = [
  { id: 'metodo', label: 'Método', icon: BookOpen },
  { id: 'soluciones', label: 'Soluciones', icon: Puzzle },
  { id: 'calendly', label: 'Calendly', icon: CalendarCheck },
]

export default function PlaybookPage() {
  const [tab, setTab] = useState<Tab>('metodo')
  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Método</h1>
        <p className="text-muted-foreground text-sm mt-1">Cómo vendes, qué vendes y cómo llegan cualificados. Liss usa todo esto en cada reunión.</p>
      </div>
      <div className="flex gap-2">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button key={id} onClick={() => setTab(id)}
            className={`flex items-center gap-2 text-sm px-4 py-2 rounded-xl border transition ${tab === id ? 'border-gold/40 bg-gold/5 text-gold' : 'border-border text-muted-foreground hover:bg-white/[0.03]'}`}>
            <Icon className="w-4 h-4" /> {label}
          </button>
        ))}
      </div>
      {tab === 'metodo' && <MethodTab />}
      {tab === 'soluciones' && <SolutionsTab />}
      {tab === 'calendly' && <CalendlyTab />}
    </div>
  )
}

function MethodTab() {
  return (
    <div className="space-y-4">
      <div className="glass-card rounded-2xl p-5">
        <h2 className="font-semibold mb-1">Las 4 fases de la llamada</h2>
        <p className="text-xs text-muted-foreground mb-4">
          En las fases 1-3 hablas ~10% y solo para preguntar. En la 4, el 90%, para demostrar autoridad.
          La cualificación cubre 1-3 y cierra pidiendo la reunión de propuesta; la propuesta es la fase 4.
        </p>
        <div className="space-y-3">
          {CALL_PHASES.map((p, i) => (
            <div key={p.id} className="rounded-xl bg-white/[0.02] border border-border/50 p-4">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold"><span className="text-gold mr-2">F{i + 1}</span>{p.title}</p>
                <span className="text-[10px] text-muted-foreground">tú hablas ~{p.franTalkTarget}%</span>
              </div>
              <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">{p.goal}</p>
              {p.gate && <p className="text-xs mt-1.5"><span className="text-gold">Puerta:</span> {p.gate}</p>}
              <ul className="mt-2 space-y-1">
                {p.questions.map((q) => <li key={q} className="text-xs text-foreground/80">· {q}</li>)}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <div className="glass-card rounded-2xl p-5">
        <h2 className="font-semibold mb-3">La regla de las 3D</h2>
        <div className="grid sm:grid-cols-3 gap-3">
          {THREE_D.map((d) => (
            <div key={d.key} className="rounded-xl bg-white/[0.02] border border-border/50 p-3">
              <p className="text-sm font-semibold text-gold">{d.label}</p>
              <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{d.hint}</p>
            </div>
          ))}
        </div>
        <p className="text-xs text-muted-foreground mt-3">Con las tres en «claro» o más, Liss propone pasar a la llamada de propuesta con la mejor solución alcanzable.</p>
      </div>
      <div className="glass-card rounded-2xl p-5">
        <h2 className="font-semibold mb-3">Reglas que Liss vigila en directo</h2>
        <ul className="space-y-1.5">
          {METHOD_RULES.map((r) => (
            <li key={r} className="text-xs flex gap-2"><span className="w-1.5 h-1.5 rounded-full bg-gold mt-1.5 flex-shrink-0" />{r}</li>
          ))}
        </ul>
      </div>
    </div>
  )
}

const LIST_FIELDS: [keyof Solution, string][] = [
  ['pains', 'Dolores que quita (uno por línea)'],
  ['outcomes', 'Resultados que consigue (uno por línea)'],
  ['proof', 'Pruebas reales (una por línea)'],
  ['avoid', 'Qué no decir (uno por línea)'],
]

const TEXT_FIELDS: [keyof Solution, string][] = [
  ['name', 'Nombre'],
  ['line', 'Línea'],
  ['price', 'Precio'],
  ['gateway', 'Paso previo típico'],
]

function SolutionsTab() {
  const [list, setList] = useState<Solution[]>(() => loadSolutions())
  const [saved, setSaved] = useState(false)

  function patch(id: string, p: Partial<Solution>) {
    setList((l) => l.map((s) => (s.id === id ? { ...s, ...p } : s)))
  }

  function save() {
    const clean = list.map((s) => ({
      ...s,
      pains: s.pains.map((x) => x.trim()).filter(Boolean),
      outcomes: s.outcomes.map((x) => x.trim()).filter(Boolean),
      proof: s.proof.map((x) => x.trim()).filter(Boolean),
      avoid: s.avoid.map((x) => x.trim()).filter(Boolean),
    }))
    setList(clean)
    saveSolutions(clean)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground">Liss elige entre estas soluciones la que mejor encaja con el dolor y el deseo de cada cliente.</p>
        <div className="flex gap-2">
          <button onClick={() => { if (window.confirm('¿Restaurar el catálogo original? Perderás tus cambios.')) setList(DEFAULT_SOLUTIONS) }}
            className="glass-card text-xs px-3 py-2 rounded-xl flex items-center gap-1.5"><RotateCcw className="w-3.5 h-3.5" /> Restaurar</button>
          <button onClick={() => setList((l) => [...l, newSolution()])}
            className="glass-card text-xs px-3 py-2 rounded-xl flex items-center gap-1.5"><Plus className="w-3.5 h-3.5" /> Añadir</button>
          <button onClick={save}
            className="gold-gradient text-primary-foreground font-semibold text-xs px-4 py-2 rounded-xl flex items-center gap-1.5">
            {saved ? <><Check className="w-3.5 h-3.5" /> Guardado</> : <><Save className="w-3.5 h-3.5" /> Guardar</>}
          </button>
        </div>
      </div>

      {list.map((s) => (
        <div key={s.id} className={`glass-card rounded-2xl p-5 space-y-3 ${s.active ? '' : 'opacity-50'}`}>
          <div className="flex items-center justify-between">
            <p className="text-[10px] text-muted-foreground font-mono">{s.id}</p>
            <div className="flex items-center gap-3">
              <label className="text-xs flex items-center gap-1.5 text-muted-foreground">
                <input type="checkbox" checked={s.active} onChange={(e) => patch(s.id, { active: e.target.checked })} /> Activa
              </label>
              <button onClick={() => setList((l) => l.filter((x) => x.id !== s.id))} className="text-muted-foreground/50 hover:text-destructive">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            {TEXT_FIELDS.map(([k, label]) => (
              <div key={k}>
                <label className="text-[11px] text-muted-foreground mb-1 block">{label}</label>
                <input value={String(s[k])} onChange={(e) => patch(s.id, { [k]: e.target.value } as Partial<Solution>)}
                  className="w-full bg-white/5 border border-border rounded-lg px-2.5 py-2 text-sm focus:outline-none focus:border-gold/50" />
              </div>
            ))}
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] text-muted-foreground mb-1 block">Para quién</label>
              <textarea value={s.idealFor} onChange={(e) => patch(s.id, { idealFor: e.target.value })}
                className="w-full bg-white/5 border border-border rounded-lg p-2.5 text-sm h-20 resize-none focus:outline-none focus:border-gold/50" />
            </div>
            <div>
              <label className="text-[11px] text-muted-foreground mb-1 block">No encaja si</label>
              <textarea value={s.notFor} onChange={(e) => patch(s.id, { notFor: e.target.value })}
                className="w-full bg-white/5 border border-border rounded-lg p-2.5 text-sm h-20 resize-none focus:outline-none focus:border-gold/50" />
            </div>
            {LIST_FIELDS.map(([k, label]) => (
              <div key={k}>
                <label className="text-[11px] text-muted-foreground mb-1 block">{label}</label>
                <textarea value={(s[k] as string[]).join('\n')}
                  onChange={(e) => patch(s.id, { [k]: e.target.value.split('\n').map((x) => x.trimStart()).filter((x, i, a) => x || i === a.length - 1) } as Partial<Solution>)}
                  className="w-full bg-white/5 border border-border rounded-lg p-2.5 text-sm h-24 resize-none focus:outline-none focus:border-gold/50" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

function CalendlyTab() {
  const [copied, setCopied] = useState(false)
  return (
    <div className="space-y-4">
      <div className="glass-card rounded-2xl p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold">Preguntas para el formulario de reserva</h2>
            <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
              Añádelas en Calendly → tu evento → Preguntas de reserva. Así cada cliente llega categorizado y la llamada
              empieza en la fase 2. Luego pega sus respuestas en su ficha y pulsa «Preparar».
            </p>
          </div>
          <button
            onClick={() => { navigator.clipboard.writeText(calendlyQuestionsAsText()); setCopied(true); toast.success('Copiadas'); setTimeout(() => setCopied(false), 2000) }}
            className="glass-card text-xs px-3 py-2 rounded-xl flex items-center gap-1.5 flex-shrink-0">
            {copied ? <Check className="w-3.5 h-3.5 text-green-400" /> : <Copy className="w-3.5 h-3.5" />} Copiar todas
          </button>
        </div>
      </div>
      {CALENDLY_QUESTIONS.map((q, i) => (
        <div key={q.id} className="glass-card rounded-2xl p-4">
          <div className="flex items-start justify-between gap-3">
            <p className="text-sm font-medium"><span className="text-gold mr-2">{i + 1}</span>{q.question}</p>
            <span className="text-[10px] text-muted-foreground whitespace-nowrap">{q.type}{q.required ? ' · obligatoria' : ' · opcional'}</span>
          </div>
          {q.options && (
            <div className="flex flex-wrap gap-1.5 mt-2">
              {q.options.map((o) => <span key={o} className="text-[11px] px-2 py-0.5 rounded-md bg-white/5 border border-border/50">{o}</span>)}
            </div>
          )}
          <p className="text-[11px] text-gold/80 mt-2">Para qué: {q.usedFor}</p>
        </div>
      ))}
    </div>
  )
}
