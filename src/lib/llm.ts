import type { LLMConfig, Message } from '@/types'

const OPENROUTER_BASE = 'https://openrouter.ai/api/v1'

function buildHeaders(apiKey: string, provider?: string) {
  return {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${apiKey}`,
    ...(provider ? { 'HTTP-Referer': 'https://liss.app', 'X-Title': 'Liss' } : {}),
  }
}

function buildBody(model: string, messages: Message[], stream = false) {
  return {
    model,
    messages,
    stream,
    max_tokens: 1024,
    temperature: 0.7,
  }
}

export async function chat(
  messages: Message[],
  config: LLMConfig,
  signal?: AbortSignal
): Promise<string> {
  const baseUrl = config.provider === 'openrouter' ? OPENROUTER_BASE : `https://api.${config.provider}.com/v1`

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: buildHeaders(config.apiKey, config.provider),
    body: JSON.stringify(buildBody(config.model, messages)),
    signal,
  })

  if (!res.ok) {
    const error = await res.text()
    throw new Error(`LLM API error: ${res.status} ${error}`)
  }

  const data = await res.json()
  return data.choices[0].message.content
}

export async function chatStream(
  messages: Message[],
  config: LLMConfig,
  onToken: (token: string) => void,
  signal?: AbortSignal
): Promise<void> {
  const baseUrl = config.provider === 'openrouter' ? OPENROUTER_BASE : `https://api.${config.provider}.com/v1`

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: buildHeaders(config.apiKey, config.provider),
    body: JSON.stringify(buildBody(config.model, messages, true)),
    signal,
  })

  if (!res.ok) {
    const error = await res.text()
    throw new Error(`LLM API error: ${res.status} ${error}`)
  }

  const reader = res.body?.getReader()
  if (!reader) throw new Error('No response body')

  const decoder = new TextDecoder()
  let buffer = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break

    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() || ''

    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed || !trimmed.startsWith('data: ')) continue
      const data = trimmed.slice(6)
      if (data === '[DONE]') return

      try {
        const parsed = JSON.parse(data)
        const content = parsed.choices?.[0]?.delta?.content
        if (content) onToken(content)
      } catch {
      }
    }
  }
}

export const DEFAULT_FREE_MODEL = 'openrouter/free'
export const DEFAULT_PRO_MODEL = 'anthropic/claude-3-haiku'

export function getDefaultConfig(): LLMConfig {
  return {
    provider: 'openrouter',
    model: DEFAULT_FREE_MODEL,
    apiKey: '',
  }
}
