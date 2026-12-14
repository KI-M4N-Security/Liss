// Browser-side LLM settings + the sales context payload sent with every /api/chat call.

import { encodeBusinessHeader, loadBusinessProfile } from './businessProfile'
import { loadSolutions, solutionsToPrompt } from './solutions'
import { clientToPrompt, useClientStore } from '@/stores/clientStore'

export type ProviderId = 'openrouter' | 'ollama'

export interface LLMSettings {
  provider: ProviderId
  model: string
  apiKey: string
}

export const LLM_STORAGE_KEY = 'liss-llm-config'

// Build-time default (NEXT_PUBLIC_LLM_PROVIDER=ollama makes the local model the out-of-the-box choice).
const DEFAULT_PROVIDER: ProviderId = process.env.NEXT_PUBLIC_LLM_PROVIDER === 'ollama' ? 'ollama' : 'openrouter'

export function defaultModelFor(provider: ProviderId): string {
  return provider === 'ollama' ? 'nemotron-3-nano:4b' : 'openrouter/free'
}

export const DEFAULT_LLM_SETTINGS: LLMSettings = {
  provider: DEFAULT_PROVIDER,
  model: defaultModelFor(DEFAULT_PROVIDER),
  apiKey: '',
}

export function loadLLMSettings(): LLMSettings {
  if (typeof window === 'undefined') return DEFAULT_LLM_SETTINGS
  try {
    const raw = localStorage.getItem(LLM_STORAGE_KEY)
    if (!raw) return DEFAULT_LLM_SETTINGS
    const parsed = JSON.parse(raw) as Partial<LLMSettings>
    const provider: ProviderId =
      parsed.provider === 'ollama' || parsed.provider === 'openrouter' ? parsed.provider : DEFAULT_PROVIDER
    return {
      provider,
      model: parsed.model || defaultModelFor(provider),
      apiKey: parsed.apiKey || '',
    }
  } catch {
    return DEFAULT_LLM_SETTINGS
  }
}

/** Headers for /api/chat: provider, model, optional key, business profile. */
export function llmHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const cfg = loadLLMSettings()
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-provider': cfg.provider,
    'x-model': cfg.model,
    ...extra,
  }
  // The OpenRouter key also serves as the fallback when the local model is unavailable.
  if (cfg.apiKey) headers['x-api-key'] = cfg.apiKey
  const biz = encodeBusinessHeader(loadBusinessProfile())
  if (biz) headers['x-business'] = biz
  return headers
}

/** Catalog + client dossier, sent in the request body (too large for headers). */
export function salesContextPayload(clientId?: string | null): { solutions: string; client: string } {
  const client = clientId ? useClientStore.getState().clients.find((c) => c.id === clientId) : undefined
  return {
    solutions: solutionsToPrompt(loadSolutions()),
    client: clientToPrompt(client),
  }
}
