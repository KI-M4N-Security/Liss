'use client'

// "Listo para llamar" — Perfor-MAX's rule applied to Liss: measure, explain, then act.
// Before the call: is the model up and warm, how will Liss hear, is there memory to spare?
// Problems show up here, with what to do, instead of in the middle of a meeting.

import { useCallback, useEffect, useState } from 'react'
import { Cpu, Ear, MemoryStick, RefreshCw, ShieldCheck } from 'lucide-react'
import type { LivePulse } from '@/hooks/useLiveCopilot'

interface Health {
  provider: 'ollama' | 'openrouter'
  model: string
  llm: { reachable: boolean; installed: boolean; loaded: boolean; vramGB: number } | null
  cloudKey: boolean
  stt: {
    local: { ok: boolean; model?: string; device?: string } | null
    deepgram: boolean
    chain?: { source: 'local' | 'groq' | 'deepgram' | 'openrouter'; configured: boolean; ready: boolean; reason?: string; minutes: number }[]
  }
  ram: { freeGB: number; totalGB: number }
}

type Tone = 'ok' | 'warn' | 'bad' | 'busy'

const STT_NAME = { local: 'Whisper local', groq: 'Groq (gratis)', deepgram: 'Deepgram (crédito)', openrouter: 'OpenRouter (pago)' } as const

function mins(m: number): string {
  return m >= 1 ? ` · ${m.toString().replace('.', ',')} min` : ''
}

/**
 * How Liss will hear, cheapest first: who transcribes now, who is in reserve, and what was spent.
 * The paid ones are only reached when the free ones above them are down or out of quota.
 */
function earRow(h: Health): { value: string; tone: Tone } {
  const chain = (h.stt.chain || []).filter((p) => p.configured)
  // the local service is probed live; a running one is usable even if a past sentence failed
  const usable = chain.filter((p) => (p.source === 'local' ? !!h.stt.local?.ok : p.ready))
  if (!usable.length) {
    const why = chain.map((p) => `${STT_NAME[p.source]}: ${p.source === 'local' ? 'apagado (npm run stt)' : p.reason || 'no disponible'}`).join(' · ')
    return { value: why ? `Sin transcripción ahora — ${why}. Usa el modo manual.` : 'Sin transcripción en el servidor: arranca npm run stt o añade GROQ_API_KEY.', tone: 'bad' }
  }
  const [first, ...rest] = usable
  const lead = first.source === 'local'
    ? `Whisper local (${h.stt.local?.device === 'cuda' ? 'GPU' : 'CPU'}) · privado y gratis${mins(first.minutes)}`
    : `${STT_NAME[first.source]}${mins(first.minutes)}`
  const reserve = rest.map((p) => `${STT_NAME[p.source]}${mins(p.minutes)}`)
  const down = chain
    .filter((p) => !usable.includes(p))
    .map((p) => `${STT_NAME[p.source]} ${p.source === 'local' ? 'apagado' : p.reason || 'en pausa'}`)
  const paidFirst = first.source === 'deepgram' || first.source === 'openrouter'
  const value = [lead, reserve.length ? `respaldo: ${reserve.join(', ')}` : '', down.join(', ')].filter(Boolean).join(' · ')
  return { value: paidFirst && h.stt.local ? `${value} · gasta crédito: arranca npm run stt` : value, tone: paidFirst ? 'warn' : 'ok' }
}

const TONE: Record<Tone, string> = {
  ok: 'bg-green-400',
  warn: 'bg-gold',
  bad: 'bg-destructive',
  busy: 'bg-gold animate-pulse',
}

function Row({ icon: Icon, label, value, tone }: { icon: typeof Cpu; label: string; value: string; tone: Tone }) {
  return (
    <div className="flex items-start gap-2.5">
      <Icon className="w-3.5 h-3.5 text-muted-foreground mt-0.5 flex-shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="text-[11px] text-muted-foreground">{label}</p>
        <p className="text-xs text-foreground leading-snug">{value}</p>
      </div>
      <span className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${TONE[tone]}`} />
    </div>
  )
}

function shortModel(model: string): string {
  if (/qwen3:4b/i.test(model)) return 'Qwen3 4B'
  if (/nemotron/i.test(model)) return 'Nemotron 3 Nano'
  return model.split('/').pop() || model
}

export function ReadyCheck({
  getHeaders, pulse, onWarm,
}: {
  getHeaders: () => Promise<Record<string, string>>
  pulse: LivePulse
  onWarm: () => void
}) {
  const [health, setHealth] = useState<Health | null>(null)
  const [failed, setFailed] = useState(false)

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/live', { headers: await getHeaders() })
      setHealth(await res.json())
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }, [getHeaders])

  useEffect(() => {
    // first reading right away, then every 15 s while on the setup screen
    const first = setTimeout(() => void load(), 0)
    const id = setInterval(() => void load(), 15000)
    return () => {
      clearTimeout(first)
      clearInterval(id)
    }
  }, [load])

  useEffect(() => {
    if (pulse.warm === 'ready') {
      const t = setTimeout(() => void load(), 0)
      return () => clearTimeout(t)
    }
  }, [pulse.warm, load])

  let model: { value: string; tone: Tone } = { value: 'Comprobando…', tone: 'busy' }
  if (failed) model = { value: 'No puedo leer el estado del servidor.', tone: 'bad' }
  else if (health?.provider === 'openrouter') {
    model = health.cloudKey
      ? { value: `${shortModel(health.model)} en la nube (OpenRouter)`, tone: 'ok' }
      : { value: 'Falta la API key de OpenRouter (Ajustes) o usa el modelo local.', tone: 'bad' }
  } else if (health?.llm) {
    const name = shortModel(health.model)
    if (!health.llm.reachable) model = { value: 'Ollama no responde: ábrelo y vuelve a comprobar.', tone: 'bad' }
    else if (!health.llm.installed) model = { value: `Falta ${name}: ollama pull ${health.model}`, tone: 'bad' }
    else if (pulse.warm === 'warming') model = { value: `${name}: preparando la llamada (la primera vez ~15 s)…`, tone: 'busy' }
    else if (pulse.warm === 'ready') model = { value: `${name} listo en la GPU${pulse.warmMs ? ` · preparado en ${(pulse.warmMs / 1000).toFixed(1).replace('.', ',')} s` : ''}`, tone: 'ok' }
    else if (pulse.warm === 'error') model = { value: `${name}: no se pudo preparar. Revisa Ollama y la memoria.`, tone: 'bad' }
    else model = health.llm.loaded
      ? { value: `${name} cargado en la GPU (${health.llm.vramGB} GB)`, tone: 'ok' }
      : { value: `${name}: se cargará al elegir el cliente o al empezar.`, tone: 'warn' }
  }

  let ear: { value: string; tone: Tone } = { value: 'Comprobando…', tone: 'busy' }
  if (health) ear = earRow(health)

  let ram: { value: string; tone: Tone } = { value: 'Comprobando…', tone: 'busy' }
  if (health) {
    const low = health.ram.freeGB < 2
    ram = {
      value: low
        ? `Solo ${health.ram.freeGB.toString().replace('.', ',')} GB libres: cierra Docker/WSL u otras apps pesadas antes de llamar.`
        : `${health.ram.freeGB.toString().replace('.', ',')} GB libres de ${Math.round(health.ram.totalGB)} GB`,
      tone: low ? 'warn' : 'ok',
    }
  }

  const allOk = [model, ear, ram].every((r) => r.tone === 'ok')

  return (
    <div className="glass-card rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ShieldCheck className={`w-3.5 h-3.5 ${allOk ? 'text-green-400' : 'text-gold'}`} />
          <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            {allOk ? 'Listo para llamar' : 'Antes de llamar'}
          </span>
        </div>
        <button
          onClick={() => { onWarm(); void load() }}
          disabled={pulse.warm === 'warming'}
          className="text-[11px] text-gold hover:text-gold-light flex items-center gap-1 disabled:opacity-50"
          title="Carga el modelo y lee el método, el catálogo y la ficha del cliente"
        >
          <RefreshCw className={`w-3 h-3 ${pulse.warm === 'warming' ? 'animate-spin' : ''}`} />
          Preparar
        </button>
      </div>
      <Row icon={Cpu} label="Cerebro" value={model.value} tone={model.tone} />
      <Row icon={Ear} label="Escucha" value={ear.value} tone={ear.tone} />
      <Row icon={MemoryStick} label="Memoria" value={ram.value} tone={ram.tone} />
      <p className="text-[10px] text-muted-foreground/60 pt-1 border-t border-border/40">
        Al elegir el cliente, Liss lee el método, tu catálogo y su ficha por adelantado: así la primera sugerencia llega al instante.
      </p>
    </div>
  )
}
