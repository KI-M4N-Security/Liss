'use client'

// "Propuesta para …" — the walk-away document after the calls.
//
// Built from what the calls left in the client dossier: their situation and goal in their own
// words (lastMeeting + 3D quotes), the solution and its price straight from the catalog.
// Liss can write it up (proposal_doc), Fran edits any text in place, then prints / saves as PDF.
// Without the model it still works: a draft is assembled from the dossier alone.

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Check, Copy, Printer, Sparkles, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/components/providers'
import { authHeaders } from '@/lib/callMemory'
import { salesContextPayload } from '@/lib/llmClient'
import { loadBusinessProfile, profileToPrompt } from '@/lib/businessProfile'
import { loadSolutions, solutionsToPrompt, type Solution } from '@/lib/solutions'
import { ungroundedFigures } from '@/lib/liveMethod'
import { clientToPrompt, useClientStore, type Client, type ProposalDoc } from '@/stores/clientStore'

/** A draft from the dossier alone — real facts only, nothing invented. */
function draftFromDossier(c: Client, sol: Solution | undefined): ProposalDoc {
  const m = c.lastMeeting
  const d = c.threeD
  return {
    solutionId: sol?.id || '',
    headline: m?.situationB ? m.situationB : `Propuesta para ${c.name}`,
    today: m?.situationA || (d?.dolor.evidence ? `«${d.dolor.evidence}»` : ''),
    goal: m?.situationB || (d?.deseo.evidence ? `«${d.deseo.evidence}»` : ''),
    plan: [],
    why: sol ? [...sol.outcomes, ...sol.proof].slice(0, 3) : [],
    answers: [],
    next: m?.nextStep || sol?.gateway || '',
    generatedAt: '',
  }
}

function docText(c: Client, doc: ProposalDoc, sol: Solution | undefined, seller: string): string {
  return [
    `Propuesta para ${c.name}`,
    doc.headline,
    doc.today && `Dónde estás hoy\n${doc.today}`,
    doc.goal && `Lo que quieres conseguir\n${doc.goal}`,
    doc.plan.length && `Cómo lo hacemos\n${doc.plan.map((p, i) => `${i + 1}. ${p.title}${p.detail ? ` — ${p.detail}` : ''}`).join('\n')}`,
    doc.why.length && `Por qué te sirve\n${doc.why.map((w) => `• ${w}`).join('\n')}`,
    doc.answers.length && `Tus dudas\n${doc.answers.map((w) => `• ${w}`).join('\n')}`,
    sol && `Inversión\n${sol.name}: ${sol.price}`,
    doc.next && `Siguiente paso\n${doc.next}`,
    seller,
  ]
    .filter(Boolean)
    .join('\n\n')
}

/** Text Fran can click and rewrite; saved when he clicks away. */
function Editable({ value, onSave, className = '', placeholder }: { value: string; onSave: (v: string) => void; className?: string; placeholder?: string }) {
  return (
    <div
      contentEditable
      suppressContentEditableWarning
      spellCheck
      data-placeholder={placeholder}
      onBlur={(e) => {
        const v = e.currentTarget.innerText.replace(/\n{3,}/g, '\n\n').trim()
        if (v !== value) onSave(v)
      }}
      className={`outline-none rounded-md -mx-1 px-1 hover:bg-amber-50 focus:bg-amber-50 print:hover:bg-transparent whitespace-pre-line empty:before:content-[attr(data-placeholder)] empty:before:text-neutral-400 empty:before:italic print:empty:hidden ${className}`}
    >
      {value}
    </div>
  )
}

function Section({ label, children, hidden }: { label: string; children: React.ReactNode; hidden?: boolean }) {
  return (
    <section className={`break-inside-avoid ${hidden ? 'print:hidden' : ''}`}>
      <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-amber-700 mb-2">{label}</h2>
      {children}
    </section>
  )
}

export default function ProposalDocument({ clientId }: { clientId: string }) {
  const { user } = useAuth()
  const client = useClientStore((s) => s.clients.find((c) => c.id === clientId))
  const update = useClientStore((s) => s.update)
  const [catalog] = useState(() => loadSolutions().filter((s) => s.active))
  const [biz] = useState(() => loadBusinessProfile())
  const [writing, setWriting] = useState(false)
  const [copied, setCopied] = useState(false)

  const solutionId = client?.proposalDoc?.solutionId || client?.recommendedSolutionId || catalog[0]?.id || ''
  const sol = catalog.find((s) => s.id === solutionId)
  const doc = useMemo(
    () => (client ? client.proposalDoc || draftFromDossier(client, sol) : null),
    [client, sol],
  )

  // any figure Liss wrote that isn't in the dossier, the catalog or the profile gets flagged
  const flags = useMemo(() => {
    if (!client || !doc) return []
    const sources = [clientToPrompt(client), solutionsToPrompt(catalog), profileToPrompt(biz), JSON.stringify(client.lastMeeting || {}), JSON.stringify(client.threeD || {})].join('\n')
    const text = [doc.headline, doc.today, doc.goal, ...doc.plan.flatMap((p) => [p.title, p.detail]), ...doc.why, ...doc.answers, doc.next].join('\n')
    return ungroundedFigures(text, sources)
  }, [client, doc, catalog, biz])

  if (!client || !doc) {
    return (
      <div className="min-h-screen flex items-center justify-center p-8">
        <div className="glass-card rounded-2xl p-8 text-center space-y-3 max-w-sm">
          <p className="text-sm text-muted-foreground">No encuentro esta ficha en este navegador.</p>
          <Link href="/dashboard/clients" className="text-gold text-sm">Ir a Clientes</Link>
        </div>
      </div>
    )
  }

  const c = client
  const save = (patch: Partial<ProposalDoc>) => update(c.id, { proposalDoc: { ...doc, ...patch } })
  const [sellerName, sellerLine] = biz.seller.split(/\s+[—-]\s+/, 2)
  const quote = c.threeD && c.threeD.dolor.level >= 2 && c.threeD.dolor.evidence ? c.threeD.dolor.evidence : ''
  const hasMeeting = !!(c.lastMeeting || c.threeD)

  async function write() {
    setWriting(true)
    const started = Date.now()
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: await authHeaders(user?.id),
        body: JSON.stringify({ action: 'proposal_doc', mode: 'cierre', solutionId, ctx: salesContextPayload(c.id) }),
      })
      const json = await res.json()
      if (!res.ok || !json.doc) throw new Error(json.error || 'sin respuesta')
      update(c.id, { proposalDoc: { ...json.doc, solutionId, generatedAt: new Date().toISOString() } })
      toast.success(`Propuesta redactada en ${((Date.now() - started) / 1000).toFixed(1).replace('.', ',')} s. Pulsa cualquier texto para cambiarlo.`)
    } catch {
      toast.error('No se pudo redactar. Revisa que el modelo esté listo.')
    }
    setWriting(false)
  }

  return (
    <div className="min-h-screen pb-16 print:pb-0 print:bg-white">
      <style>{'@page { size: A4; margin: 14mm 16mm; } @media print { html, body { background: #fff !important; } }'}</style>

      {/* toolbar — never printed */}
      <div className="sticky top-0 z-10 border-b border-border/60 bg-background/90 backdrop-blur print:hidden">
        <div className="max-w-[820px] mx-auto px-4 py-3 flex flex-wrap items-center gap-2">
          <Link href={`/dashboard/clients?id=${encodeURIComponent(c.id)}`} className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1 mr-auto">
            <ArrowLeft className="w-3.5 h-3.5" /> Ficha de {c.name}
          </Link>
          <select
            value={solutionId}
            onChange={(e) => save({ solutionId: e.target.value })}
            className="bg-white/5 border border-border rounded-lg text-xs px-2 py-1.5 max-w-[220px]"
            title="Solución del catálogo (el precio sale de aquí)"
          >
            {catalog.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <button onClick={write} disabled={writing}
            className="gold-gradient text-primary-foreground font-semibold px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5 disabled:opacity-60">
            <Sparkles className={`w-3.5 h-3.5 ${writing ? 'animate-pulse' : ''}`} />
            {writing ? 'Redactando…' : c.proposalDoc?.generatedAt ? 'Rehacer con Liss' : 'Redactar con Liss'}
          </button>
          <button
            onClick={() => { void navigator.clipboard.writeText(docText(c, doc, sol, biz.seller)); setCopied(true); setTimeout(() => setCopied(false), 2000) }}
            className="glass-card px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5">
            {copied ? <Check className="w-3.5 h-3.5 text-green-400" /> : <Copy className="w-3.5 h-3.5" />} Copiar texto
          </button>
          <button onClick={() => window.print()} className="glass-card px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5">
            <Printer className="w-3.5 h-3.5" /> Imprimir / PDF
          </button>
        </div>
        {(flags.length > 0 || !hasMeeting) && (
          <div className="max-w-[820px] mx-auto px-4 pb-3 space-y-1">
            {flags.map((f) => (
              <p key={f} className="text-xs text-gold flex items-center gap-1.5">
                <TriangleAlert className="w-3.5 h-3.5" /> Comprueba «{f}»: no está en la ficha ni en el catálogo.
              </p>
            ))}
            {!hasMeeting && (
              <p className="text-xs text-muted-foreground">Esta ficha aún no tiene ninguna reunión: la propuesta saldrá genérica hasta que hables con el cliente.</p>
            )}
          </div>
        )}
      </div>

      {/* the paper */}
      <article className="max-w-[820px] mx-auto mt-8 bg-white text-neutral-900 rounded-2xl shadow-2xl shadow-black/40 px-14 py-12 space-y-8 print:mt-0 print:shadow-none print:rounded-none print:px-0 print:py-0 print:max-w-none">
        <header className="flex items-start justify-between gap-6 border-b border-neutral-200 pb-6">
          <div>
            <p className="text-[11px] uppercase tracking-[0.18em] text-neutral-500">Propuesta para</p>
            <p className="text-lg font-semibold">{c.name}{c.contact ? <span className="text-neutral-500 font-normal"> · {c.contact}</span> : null}</p>
          </div>
          <div className="text-right">
            <p className="text-sm font-semibold">{sellerName}</p>
            {sellerLine && <p className="text-xs text-neutral-500 max-w-[260px]">{sellerLine}</p>}
            <p className="text-xs text-neutral-400 mt-1">{new Date().toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
          </div>
        </header>

        <Editable value={doc.headline} onSave={(v) => save({ headline: v })} placeholder="Título de la propuesta"
          className="text-3xl font-semibold tracking-tight leading-tight text-neutral-950" />

        <div className="grid md:grid-cols-2 print:grid-cols-2 gap-8">
          <Section label="Dónde estás hoy">
            <Editable value={doc.today} onSave={(v) => save({ today: v })} placeholder="Su situación hoy, con sus palabras" className="text-[15px] leading-relaxed text-neutral-700" />
            {quote && !doc.today.includes(quote.slice(0, 20)) && (
              <blockquote className="mt-3 border-l-2 border-amber-500 pl-3 text-sm italic text-neutral-600">«{quote}»</blockquote>
            )}
          </Section>
          <Section label="Lo que quieres conseguir">
            <Editable value={doc.goal} onSave={(v) => save({ goal: v })} placeholder="Lo que quiere conseguir" className="text-[15px] leading-relaxed text-neutral-700" />
          </Section>
        </div>

        <Section label="Cómo lo hacemos" hidden={!doc.plan.length}>
          {doc.plan.length ? (
            <ol className="grid md:grid-cols-3 print:grid-cols-3 gap-4">
              {doc.plan.map((p, i) => (
                <li key={i} className="rounded-xl border border-neutral-200 p-4">
                  <p className="text-amber-600 text-sm font-semibold mb-1">{i + 1}</p>
                  <Editable value={p.title} onSave={(v) => save({ plan: doc.plan.map((x, j) => (j === i ? { ...x, title: v } : x)) })} className="font-semibold text-sm" />
                  <Editable value={p.detail} onSave={(v) => save({ plan: doc.plan.map((x, j) => (j === i ? { ...x, detail: v } : x)) })} className="text-sm text-neutral-600 mt-1 leading-relaxed" />
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-neutral-400 italic">Pulsa «Redactar con Liss» para escribir los pasos a partir de la reunión.</p>
          )}
        </Section>

        {doc.why.length > 0 && (
          <Section label="Por qué te sirve">
            <ul className="space-y-1.5">
              {doc.why.map((w, i) => (
                <li key={i} className="flex gap-2 text-[15px] text-neutral-700">
                  <span className="mt-2 w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                  <Editable value={w} onSave={(v) => save({ why: doc.why.map((x, j) => (j === i ? v : x)).filter(Boolean) })} className="flex-1" />
                </li>
              ))}
            </ul>
          </Section>
        )}

        {doc.answers.length > 0 && (
          <Section label="Sobre tus dudas">
            <ul className="space-y-1.5">
              {doc.answers.map((w, i) => (
                <li key={i} className="text-[15px] text-neutral-700">
                  <Editable value={w} onSave={(v) => save({ answers: doc.answers.map((x, j) => (j === i ? v : x)).filter(Boolean) })} />
                </li>
              ))}
            </ul>
          </Section>
        )}

        {sol && (
          <section className="break-inside-avoid rounded-2xl bg-neutral-950 text-white p-6 flex flex-wrap items-end justify-between gap-4 print:bg-white print:text-neutral-900 print:border print:border-neutral-300">
            <div className="max-w-md">
              <p className="text-[11px] uppercase tracking-[0.14em] text-amber-400 print:text-amber-700 mb-1">Inversión</p>
              <p className="font-semibold">{sol.name}</p>
              {biz.included && <p className="text-xs text-white/60 print:text-neutral-500 mt-1 leading-relaxed">Incluye: {biz.included}</p>}
            </div>
            <p className="text-2xl font-semibold tracking-tight text-amber-400 print:text-neutral-950">{sol.price}</p>
          </section>
        )}

        <Section label="Siguiente paso">
          <Editable value={doc.next} onSave={(v) => save({ next: v })} placeholder="El siguiente paso, una sola llamada a la acción" className="text-[15px] font-medium text-neutral-900" />
        </Section>
      </article>
    </div>
  )
}
