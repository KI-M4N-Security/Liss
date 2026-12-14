'use client'

import { useState } from 'react'
import { motion } from 'framer-motion'
import { Key, Save, Check, RefreshCw, Zap, Info, Briefcase } from 'lucide-react'
import { loadBusinessProfile, saveBusinessProfile, DEFAULT_BUSINESS_PROFILE, type BusinessProfile } from '@/lib/businessProfile'

interface LLMConfig {
  provider: string
  model: string
  apiKey: string
}

const presetModels = [
  { provider: 'openrouter', model: 'openrouter/free', label: 'Auto (Best Free)' },
  { provider: 'openrouter', model: 'meta-llama/llama-3.3-70b-instruct:free', label: 'Llama 3.3 70B (Free)' },
  { provider: 'openrouter', model: 'deepseek/deepseek-v4-flash:free', label: 'DeepSeek V4 Flash (Free)' },
  { provider: 'openrouter', model: 'qwen/qwen3-coder:free', label: 'Qwen 3 Coder (Free)' },
]

export default function SettingsPage() {
  const [config, setConfig] = useState<LLMConfig>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('liss-llm-config')
      if (saved) {
        try {
          return JSON.parse(saved) as LLMConfig
        } catch {}
      }
    }
    return {
      provider: 'openrouter',
      model: 'openrouter/free',
      apiKey: '',
    }
  })
  const [saved, setSaved] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<string | null>(null)
  const [biz, setBiz] = useState<BusinessProfile>(() => loadBusinessProfile())
  const [bizSaved, setBizSaved] = useState(false)

  function handleSave() {
    localStorage.setItem('liss-llm-config', JSON.stringify(config))
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  function handleSaveBiz() {
    saveBusinessProfile(biz)
    setBizSaved(true)
    setTimeout(() => setBizSaved(false), 2000)
  }

  async function handleTest() {
    setTesting(true)
    setTestResult(null)
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': config.apiKey,
          'x-model': config.model,
        },
        body: JSON.stringify({ action: 'test', config }),
      })
      if (res.ok) {
        setTestResult('Connection successful!')
      } else {
        const err = await res.text()
        setTestResult(`Error: ${err}`)
      }
    } catch (err: unknown) {
      setTestResult(`Error: ${err instanceof Error ? err.message : 'Unknown error'}`)
    }
    setTesting(false)
  }

  return (
    <div className="max-w-3xl mx-auto space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Ajustes</h1>
        <p className="text-muted-foreground text-sm mt-1">Configura Liss y tu perfil de negocio</p>
      </div>

      <div className="glass-card rounded-2xl p-6 space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gold/10 flex items-center justify-center">
            <Zap className="w-5 h-5 text-gold" />
          </div>
          <div>
            <h2 className="font-semibold">LLM Provider</h2>
            <p className="text-sm text-muted-foreground">
              Choose the AI model that powers Liss. Free models available via OpenRouter.
            </p>
          </div>
        </div>

        <div>
          <label className="block text-sm text-muted-foreground mb-2">Quick Select</label>
          <div className="grid grid-cols-2 gap-2">
            {presetModels.map((preset) => (
              <button
                key={preset.model}
                onClick={() => setConfig({ ...config, provider: preset.provider, model: preset.model })}
                className={`text-left glass-card rounded-xl p-3 transition text-sm ${
                  config.model === preset.model
                    ? 'border-gold/30 bg-gold/5'
                    : 'hover:bg-white/[0.03]'
                }`}
              >
                <p className="font-medium">{preset.label}</p>
                <p className="text-xs text-muted-foreground/60 mt-0.5">{preset.provider}</p>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-sm text-muted-foreground mb-2">API Key</label>
            <div className="relative">
              <Key className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input
                type="password"
                value={config.apiKey}
                onChange={(e) => setConfig({ ...config, apiKey: e.target.value })}
                placeholder="sk-or-..."
                className="w-full bg-white/5 border border-border rounded-xl py-3 pl-11 pr-4 text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-gold/50 transition text-sm font-mono"
              />
            </div>
            <p className="text-xs text-muted-foreground/60 mt-1.5">
              Get a free API key at openrouter.ai/keys. Your key is stored locally in your browser.
            </p>
          </div>

          <div>
            <label className="block text-sm text-muted-foreground mb-2">Model</label>
            <input
              type="text"
              value={config.model}
              onChange={(e) => setConfig({ ...config, model: e.target.value })}
               placeholder="openrouter/free"
              className="w-full bg-white/5 border border-border rounded-xl py-3 px-4 text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-gold/50 transition text-sm font-mono"
            />
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={handleSave}
            className="gold-gradient text-primary-foreground font-semibold px-5 py-2.5 rounded-xl hover:opacity-90 transition flex items-center gap-2 text-sm"
          >
            {saved ? (
              <>
                <Check className="w-4 h-4" /> Saved
              </>
            ) : (
              <>
                <Save className="w-4 h-4" /> Save Config
              </>
            )}
          </button>
          <button
            onClick={handleTest}
            disabled={testing || !config.apiKey}
            className="glass-card text-sm px-5 py-2.5 rounded-xl hover:bg-white/[0.04] transition flex items-center gap-2 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${testing ? 'animate-spin' : ''}`} />
            Test Connection
          </button>
        </div>

        {testResult && (
          <motion.div
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            className={`p-3 rounded-xl text-sm ${
              testResult.includes('successful')
                ? 'bg-green-500/10 text-green-400 border border-green-500/20'
                : 'bg-destructive/10 text-destructive border border-destructive/20'
            }`}
          >
            {testResult}
          </motion.div>
        )}
      </div>

      <div className="glass-card rounded-2xl p-6 space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gold/10 flex items-center justify-center">
            <Briefcase className="w-5 h-5 text-gold" />
          </div>
          <div>
            <h2 className="font-semibold">Perfil de negocio</h2>
            <p className="text-sm text-muted-foreground">
              Tu oferta y posicionamiento. Liss lo usa en cada respuesta, incluso sin documentos subidos.
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-sm text-muted-foreground mb-1.5">Quién vende</label>
            <input
              value={biz.seller}
              onChange={(e) => setBiz({ ...biz, seller: e.target.value })}
              className="w-full bg-white/5 border border-border rounded-xl py-2.5 px-3 text-sm text-foreground focus:outline-none focus:border-gold/50"
            />
          </div>
          {([
            ['offer', 'Qué vendemos'],
            ['pricing', 'Precio'],
            ['included', 'Qué incluye'],
            ['positioning', 'Posicionamiento / por qué nosotros'],
            ['tone', 'Tono para textos que redacte Liss'],
          ] as const).map(([field, label]) => (
            <div key={field}>
              <label className="block text-sm text-muted-foreground mb-1.5">{label}</label>
              <textarea
                value={biz[field]}
                onChange={(e) => setBiz({ ...biz, [field]: e.target.value })}
                className="w-full bg-white/5 border border-border rounded-xl py-2.5 px-3 text-sm text-foreground focus:outline-none focus:border-gold/50 resize-none h-20"
              />
            </div>
          ))}
          <div>
            <label className="block text-sm text-muted-foreground mb-1.5">Idioma por defecto</label>
            <div className="flex gap-2">
              {(['es', 'en'] as const).map((l) => (
                <button
                  key={l}
                  onClick={() => setBiz({ ...biz, language: l })}
                  className={`glass-card rounded-xl px-4 py-2 text-sm transition border ${biz.language === l ? 'border-gold/40 bg-gold/5 text-gold' : 'hover:bg-white/[0.03]'}`}
                >
                  {l === 'es' ? 'Español' : 'English'}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={handleSaveBiz}
            className="gold-gradient text-primary-foreground font-semibold px-5 py-2.5 rounded-xl hover:opacity-90 transition flex items-center gap-2 text-sm"
          >
            {bizSaved ? <><Check className="w-4 h-4" /> Guardado</> : <><Save className="w-4 h-4" /> Guardar perfil</>}
          </button>
          <button
            onClick={() => setBiz(DEFAULT_BUSINESS_PROFILE)}
            className="glass-card text-sm px-5 py-2.5 rounded-xl hover:bg-white/[0.04] transition"
          >
            Restablecer
          </button>
        </div>
      </div>

      <div className="glass-card rounded-2xl p-6">
        <div className="flex items-start gap-3 mb-4">
          <Info className="w-5 h-5 text-gold mt-0.5" />
          <div>
            <h3 className="font-semibold mb-1">Sobre Liss</h3>
            <div className="text-sm text-muted-foreground space-y-1">
              <p>Copiloto de ventas &mdash; modos Validar / Brief / Cierre</p>
              <p>Stack: Next.js 16, Supabase, OpenRouter, Deepgram, Tailwind v4</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
