// Server-side LLM gateway: OpenRouter (cloud) or Ollama (local, e.g. Nemotron on W:).
//
// Provider resolution, per request:
//   x-provider header ('openrouter' | 'ollama')  ->  env LLM_PROVIDER  ->  'openrouter'
// Ollama's base URL comes ONLY from env (OLLAMA_BASE_URL) — never from the client — so the
// API can't be pointed at arbitrary hosts.
// If the local model fails (not running, out of memory) and an OpenRouter key is available,
// the call falls back to OpenRouter so a live meeting is never left without answers.

import type { NextRequest } from 'next/server'

export type LLMProvider = 'openrouter' | 'ollama'

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface LLMConfig {
  provider: LLMProvider
  model: string
  apiKey: string
}

export interface ChatOptions {
  /** ask the model for a single JSON object (Ollama: format=json) */
  json?: boolean
  maxTokens?: number
  temperature?: number
  /** cancels the request (and the local generation) when the caller goes away */
  signal?: AbortSignal
}

const OPENROUTER_BASE = 'https://openrouter.ai/api/v1'
const OPENROUTER_DEFAULT_MODEL = 'openrouter/free'

// Qwen3-4B-Instruct (2507): plain transformer, so a growing conversation re-reads only the new
// line (0.15–0.3 s on a GTX 1660) instead of ~1000 tokens on the hybrid Nemotron (4.6 s).
export const OLLAMA_DEFAULT_MODEL = 'qwen3:4b-instruct-2507-q4_K_M'

function ollamaBase(): string {
  return (process.env.OLLAMA_BASE_URL || 'http://localhost:11434').replace(/\/+$/, '')
}

function ollamaDefaultModel(): string {
  return process.env.OLLAMA_MODEL || OLLAMA_DEFAULT_MODEL
}

export function resolveLLMConfig(req: NextRequest, override?: Partial<LLMConfig>): LLMConfig {
  const headerProvider = (override?.provider || req.headers.get('x-provider') || '').toLowerCase()
  const envProvider = (process.env.LLM_PROVIDER || '').toLowerCase()
  const provider: LLMProvider =
    headerProvider === 'ollama' || headerProvider === 'openrouter'
      ? headerProvider
      : envProvider === 'ollama'
        ? 'ollama'
        : 'openrouter'

  const apiKey = override?.apiKey || req.headers.get('x-api-key') || process.env.OPENROUTER_API_KEY || ''
  const requested = override?.model || req.headers.get('x-model') || ''

  let model: string
  if (provider === 'ollama') {
    // OpenRouter ids look like "vendor/model"; Ollama tags look like "name:tag".
    model = requested && !requested.includes('/') ? requested : ollamaDefaultModel()
  } else {
    model = requested && requested.includes('/') ? requested : OPENROUTER_DEFAULT_MODEL
  }
  return { provider, model, apiKey }
}

/** Why a config can't run at all (null = OK). */
export function configProblem(cfg: LLMConfig): string | null {
  if (cfg.provider === 'openrouter' && !cfg.apiKey) {
    return 'No hay API key de OpenRouter. Añádela en Ajustes o usa el modelo local (Ollama).'
  }
  return null
}

async function callOpenRouter(messages: ChatMessage[], apiKey: string, model: string, opts: ChatOptions): Promise<string> {
  const res = await fetch(`${OPENROUTER_BASE}/chat/completions`, {
    signal: opts.signal,
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
      'HTTP-Referer': 'https://liss.app',
      'X-Title': 'Liss',
    },
    body: JSON.stringify({
      model,
      messages,
      max_tokens: opts.maxTokens ?? 2048,
      temperature: opts.temperature ?? 0.7,
    }),
  })
  if (!res.ok) throw new Error(`LLM error: ${(await res.text()).slice(0, 300)}`)
  const data = await res.json()
  const content = data.choices?.[0]?.message?.content
  if (!content) throw new Error(`OpenRouter returned unexpected response: ${JSON.stringify(data).slice(0, 200)}`)
  return content
}

async function callOllama(messages: ChatMessage[], model: string, opts: ChatOptions, withThink = true): Promise<string> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), Number(process.env.OLLAMA_TIMEOUT_MS || 90000))
  const onAbort = () => controller.abort()
  opts.signal?.addEventListener('abort', onAbort)
  try {
    const body = ollamaBody(messages, model, opts, withThink, false)

    const res = await fetch(`${ollamaBase()}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
    const text = await res.text()
    if (!res.ok) {
      if (withThink && /think/i.test(text)) return callOllama(messages, model, opts, false)
      throw new Error(`Ollama error (${res.status}): ${text.slice(0, 300)}`)
    }
    const data = JSON.parse(text)
    if (data.error) throw new Error(`Ollama error: ${String(data.error).slice(0, 300)}`)
    const content: string = data.message?.content || ''
    if (!content.trim()) throw new Error('Ollama returned an empty response')
    return content
  } finally {
    clearTimeout(timeout)
    opts.signal?.removeEventListener('abort', onAbort)
  }
}

function ollamaBody(messages: ChatMessage[], model: string, opts: ChatOptions, withThink: boolean, stream: boolean) {
  const body: Record<string, unknown> = {
    model,
    messages,
    stream,
    keep_alive: '30m',
    options: {
      temperature: opts.temperature ?? 0.4,
      num_ctx: Number(process.env.OLLAMA_NUM_CTX || 8192),
      num_predict: opts.maxTokens ?? 1024,
    },
  }
  // Nemotron / Qwen3 etc. "think" by default — far too slow for a live call.
  if (withThink) body.think = false
  if (opts.json) body.format = 'json'
  return body
}

function isAbort(err: unknown): boolean {
  return err instanceof Error && (err.name === 'AbortError' || /aborted/i.test(err.message))
}

/**
 * Streams the reply token by token (live answers appear while they are being written).
 * Ollama: NDJSON. OpenRouter: SSE. Stops the generation as soon as `signal` aborts.
 */
export async function* chatStream(cfg: LLMConfig, messages: ChatMessage[], opts: ChatOptions = {}): AsyncGenerator<string> {
  if (cfg.provider === 'ollama') {
    const res = await fetch(`${ollamaBase()}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(ollamaBody(messages, cfg.model, opts, true, true)),
      signal: opts.signal,
    })
    if (!res.ok || !res.body) throw new Error(`Ollama error (${res.status}): ${(await res.text()).slice(0, 200)}`)
    yield* readLines(res.body, (line) => {
      const j = JSON.parse(line)
      if (j.error) throw new Error(`Ollama error: ${j.error}`)
      return j.message?.content || ''
    })
    return
  }
  const res = await fetch(`${OPENROUTER_BASE}/chat/completions`, {
    method: 'POST',
    signal: opts.signal,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey}`,
      'HTTP-Referer': 'https://liss.app',
      'X-Title': 'Liss',
    },
    body: JSON.stringify({ model: cfg.model, messages, stream: true, max_tokens: opts.maxTokens ?? 512, temperature: opts.temperature ?? 0.5 }),
  })
  if (!res.ok || !res.body) throw new Error(`LLM error: ${(await res.text()).slice(0, 200)}`)
  yield* readLines(res.body, (line) => {
    if (!line.startsWith('data:')) return ''
    const data = line.slice(5).trim()
    if (!data || data === '[DONE]') return ''
    return JSON.parse(data).choices?.[0]?.delta?.content || ''
  })
}

async function* readLines(body: ReadableStream<Uint8Array>, parse: (line: string) => string): AsyncGenerator<string> {
  const reader = body.getReader()
  const dec = new TextDecoder()
  let buf = ''
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      buf += dec.decode(value, { stream: true })
      let i: number
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim()
        buf = buf.slice(i + 1)
        if (!line) continue
        const piece = parse(line)
        if (piece) yield piece
      }
    }
  } finally {
    reader.releaseLock()
  }
}

/** What the local model server reports: reachable, which models are loaded, VRAM in use. */
export async function ollamaStatus(model: string): Promise<{ reachable: boolean; installed: boolean; loaded: boolean; vramGB: number }> {
  try {
    const [tags, ps] = await Promise.all([
      fetch(`${ollamaBase()}/api/tags`, { signal: AbortSignal.timeout(2000) }).then((r) => r.json()),
      fetch(`${ollamaBase()}/api/ps`, { signal: AbortSignal.timeout(2000) }).then((r) => r.json()),
    ])
    const running = (ps.models || []).find((m: { name: string }) => m.name === model)
    return {
      reachable: true,
      installed: (tags.models || []).some((m: { name: string }) => m.name === model),
      loaded: !!running,
      vramGB: running ? Math.round((running.size_vram / 1e9) * 10) / 10 : 0,
    }
  } catch {
    return { reachable: false, installed: false, loaded: false, vramGB: 0 }
  }
}

export async function chatComplete(cfg: LLMConfig, messages: ChatMessage[], opts: ChatOptions = {}): Promise<string> {
  if (cfg.provider === 'ollama') {
    try {
      return await callOllama(messages, cfg.model, opts)
    } catch (err) {
      if (isAbort(err) || opts.signal?.aborted) throw err
      if (cfg.apiKey && process.env.LLM_FALLBACK !== 'off') {
        console.warn('[llm] local model failed, falling back to OpenRouter:', err instanceof Error ? err.message : err)
        return callOpenRouter(messages, cfg.apiKey, OPENROUTER_DEFAULT_MODEL, opts)
      }
      throw err
    }
  }
  return callOpenRouter(messages, cfg.apiKey, cfg.model, opts)
}

// LLMs often wrap JSON in ```fences``` or add prose. Extract and parse the first JSON value robustly.
export function safeJsonParse<T = unknown>(raw: string): T | null {
  if (!raw) return null
  let s = raw.trim()
  // drop <think>...</think> blocks some local models still emit
  s = s.replace(/<think>[\s\S]*?<\/think>/gi, '').trim()
  s = s.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim()
  try {
    return JSON.parse(s) as T
  } catch {
    const match = s.match(/\{[\s\S]*\}/) || s.match(/\[[\s\S]*\]/)
    if (match) {
      try {
        return JSON.parse(match[0]) as T
      } catch {
        return null
      }
    }
    return null
  }
}
