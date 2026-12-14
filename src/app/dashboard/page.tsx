'use client'

import { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import Link from 'next/link'
import { Phone, Users, BookOpen, ArrowRight, Check, Flame, Sparkles } from 'lucide-react'
import { useAuth } from '@/components/providers'
import { supabase } from '@/lib/supabase'
import { useClientStore, STAGES, type Client } from '@/stores/clientStore'
import { threeDReady, THREE_D } from '@/lib/salesMethod'
import { loadLLMSettings } from '@/lib/llmClient'

interface CallRow {
  id: string
  status: string
  created_at: string
  business_name: string | null
  investor_name: string | null
  meeting_type: string | null
}

const MODE_LABEL: Record<string, string> = { validar: 'Cualificación', brief: 'Brief', cierre: 'Propuesta' }

/** The one thing to do next with a client, following the method. */
function nextStep(c: Client): { label: string; hot: boolean } | null {
  if (c.stage === 'perdido' || c.stage === 'cliente') return null
  if (c.stage === 'propuesta') return { label: 'Llamada de propuesta', hot: true }
  if (threeDReady(c.threeD)) return { label: 'Tiene las 3D: pásalo a propuesta', hot: true }
  if (!c.prep) return { label: 'Preparar la cualificación', hot: false }
  return { label: 'Cualificar: buscar las 3D', hot: false }
}

function Dots({ c }: { c: Client }) {
  return (
    <div className="flex gap-1" title="Dolor · Dinero · Deseo">
      {THREE_D.map((d) => {
        const level = c.threeD?.[d.key]?.level ?? 0
        return (
          <span
            key={d.key}
            className={`w-1.5 h-1.5 rounded-full ${level >= 2 ? 'bg-gold' : level === 1 ? 'bg-gold/40' : 'bg-white/10'}`}
          />
        )
      })}
    </div>
  )
}

export default function DashboardPage() {
  const { user, profile } = useAuth()
  const clients = useClientStore((s) => s.clients)
  const [calls, setCalls] = useState<CallRow[] | null>(null)
  const [setup] = useState(() => {
    if (typeof window === 'undefined') return { llm: false, business: false }
    const llm = loadLLMSettings()
    return {
      llm: llm.provider === 'ollama' || !!llm.apiKey,
      business: !!localStorage.getItem('liss-business-profile'),
    }
  })

  useEffect(() => {
    if (!user?.id) return
    let alive = true
    supabase
      .from('calls')
      .select('id, status, created_at, business_name, investor_name, meeting_type')
      .order('created_at', { ascending: false })
      .limit(50)
      .then(({ data }) => {
        if (alive) setCalls((data as CallRow[]) || [])
      })
    return () => {
      alive = false
    }
  }, [user?.id])

  const monthStart = useMemo(() => {
    const d = new Date()
    return new Date(d.getFullYear(), d.getMonth(), 1).getTime()
  }, [])

  const active = clients.filter((c) => c.stage !== 'perdido' && c.stage !== 'cliente')
  const ready = active.filter((c) => c.stage !== 'propuesta' && threeDReady(c.threeD))
  const inProposal = clients.filter((c) => c.stage === 'propuesta')
  const won = clients.filter((c) => c.stage === 'cliente')
  const callsThisMonth = (calls || []).filter((c) => new Date(c.created_at).getTime() >= monthStart).length

  const todo = active
    .map((c) => ({ c, step: nextStep(c) }))
    .filter((x): x is { c: Client; step: { label: string; hot: boolean } } => !!x.step)
    .sort((a, b) => Number(b.step.hot) - Number(a.step.hot) || b.c.updatedAt.localeCompare(a.c.updatedAt))
    .slice(0, 5)

  const stats = [
    { label: 'Reuniones este mes', value: calls === null ? '·' : String(callsThisMonth), note: 'Ver historial', href: '/dashboard/calls' },
    { label: 'Clientes activos', value: String(active.length), note: 'En el embudo', href: '/dashboard/clients' },
    { label: 'Con las 3D', value: String(ready.length), note: 'Listos para proponer', href: '/dashboard/clients' },
    { label: 'En propuesta', value: String(inProposal.length), note: `${won.length} ganados`, href: '/dashboard/clients' },
  ]

  const steps = [
    { label: 'Conecta tu modelo (Ajustes)', done: setup.llm, href: '/dashboard/settings' },
    { label: 'Rellena tu perfil de negocio (Ajustes)', done: setup.business, href: '/dashboard/settings' },
    { label: 'Prepara a un cliente (Clientes → Preparar)', done: clients.some((c) => !!c.prep), href: '/dashboard/clients' },
    { label: 'Haz una reunión de prueba (modo manual)', done: (calls || []).some((c) => c.status === 'completed'), href: '/dashboard/call' },
  ]
  const doneCount = steps.filter((s) => s.done).length

  const firstName = profile?.company_name && profile.company_name !== 'Admin' ? profile.company_name : ''

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Panel{firstName && <span className="text-muted-foreground font-normal"> · {firstName}</span>}</h1>
          <p className="text-muted-foreground text-sm mt-1">Quién necesita qué, y la siguiente reunión que cierra.</p>
        </div>
        <Link
          href="/dashboard/call"
          className="gold-gradient text-primary-foreground font-semibold px-5 py-2.5 rounded-xl hover:opacity-90 transition flex items-center gap-2 text-sm gold-glow"
        >
          <Phone className="w-4 h-4" /> Empezar reunión
        </Link>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((stat, i) => (
          <motion.div key={stat.label} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}>
            <Link href={stat.href} className="glass-card rounded-2xl p-5 block hover:bg-white/[0.04] transition">
              <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1">{stat.label}</p>
              <p className="text-3xl font-bold mb-1">{stat.value}</p>
              <p className="text-xs text-muted-foreground/60">{stat.note}</p>
            </Link>
          </motion.div>
        ))}
      </div>

      <div className="grid lg:grid-cols-5 gap-4">
        <div className="lg:col-span-3 glass-card rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold">Siguiente paso</h2>
            <Link href="/dashboard/clients" className="text-xs text-gold hover:text-gold-light flex items-center gap-1">
              Todos los clientes <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
          {todo.length === 0 ? (
            <div className="text-sm text-muted-foreground py-6 text-center">
              No hay clientes en el embudo.{' '}
              <Link href="/dashboard/clients" className="text-gold hover:text-gold-light">Añade el primero</Link>
              {' '}con sus respuestas de Calendly.
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {todo.map(({ c, step }) => (
                <li key={c.id}>
                  <Link href={`/dashboard/clients?id=${c.id}`} className="flex items-center gap-3 py-3 group">
                    <div className="w-8 h-8 rounded-lg bg-gold/10 flex items-center justify-center text-gold text-xs font-bold flex-shrink-0">
                      {c.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium truncate">{c.name}</p>
                      <p className="text-xs text-muted-foreground truncate">
                        {STAGES.find((s) => s.id === c.stage)?.label}
                        {c.sector && <> · {c.sector}</>}
                      </p>
                    </div>
                    <Dots c={c} />
                    <span className={`text-xs px-2 py-1 rounded-lg flex items-center gap-1 whitespace-nowrap ${step.hot ? 'bg-gold/10 text-gold' : 'text-muted-foreground'}`}>
                      {step.hot && <Flame className="w-3 h-3" />}
                      {step.label}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-muted-foreground/40 group-hover:text-gold transition" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="lg:col-span-2 space-y-4">
          <div className="glass-card rounded-2xl p-6">
            <h2 className="font-semibold mb-4">Últimas reuniones</h2>
            {calls === null ? (
              <p className="text-sm text-muted-foreground">Cargando…</p>
            ) : calls.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aún no hay reuniones. Prueba una en modo manual.</p>
            ) : (
              <ul className="space-y-2.5">
                {calls.slice(0, 4).map((call) => (
                  <li key={call.id} className="flex items-center justify-between text-sm gap-3">
                    <span className="truncate">{call.business_name || call.investor_name || 'Reunión'}</span>
                    <span className="text-xs text-muted-foreground whitespace-nowrap">
                      {MODE_LABEL[call.meeting_type || ''] || 'Reunión'} · {new Date(call.created_at).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Link href="/dashboard/clients" className="glass-card rounded-2xl p-4 hover:bg-white/[0.04] transition group">
              <Users className="w-4 h-4 text-gold mb-2" />
              <p className="text-sm font-medium">Clientes</p>
              <p className="text-xs text-muted-foreground">Fichas y preparación</p>
            </Link>
            <Link href="/dashboard/playbook" className="glass-card rounded-2xl p-4 hover:bg-white/[0.04] transition group">
              <BookOpen className="w-4 h-4 text-gold mb-2" />
              <p className="text-sm font-medium">Método</p>
              <p className="text-xs text-muted-foreground">Fases, 3D y soluciones</p>
            </Link>
          </div>
        </div>
      </div>

      {doneCount < steps.length && (
        <div className="glass-card rounded-2xl p-6 border-gold/10">
          <div className="flex items-start justify-between">
            <div>
              <h3 className="font-semibold mb-1 flex items-center gap-2"><Sparkles className="w-4 h-4 text-gold" /> Primeros pasos</h3>
              <p className="text-sm text-muted-foreground">Deja Liss listo para tu próxima reunión</p>
            </div>
            <div className="w-8 h-8 rounded-full bg-gold/10 flex items-center justify-center">
              <span className="text-xs font-bold text-gold">{doneCount}/{steps.length}</span>
            </div>
          </div>
          <div className="mt-4 space-y-2">
            {steps.map((item) => (
              <Link key={item.label} href={item.href} className="flex items-center gap-3 text-sm group">
                <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${item.done ? 'bg-gold border-gold' : 'border-border group-hover:border-gold/50'}`}>
                  {item.done && <Check className="w-2.5 h-2.5 text-primary-foreground" />}
                </div>
                <span className={item.done ? 'text-muted-foreground/60 line-through' : 'group-hover:text-foreground'}>{item.label}</span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
