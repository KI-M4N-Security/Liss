import { NextRequest, NextResponse } from 'next/server'

export const runtime = 'nodejs'

const DEEPGRAM_BASE = 'https://api.deepgram.com/v1/listen'

const TRANSCRIBE_BASE = process.env.OPENROUTER_API_KEY
  ? 'https://openrouter.ai/api/v1/audio/transcriptions'
  : null

async function fallbackWhisper(audioBuffer: Buffer, mimeType: string): Promise<string> {
  if (!TRANSCRIBE_BASE || !process.env.OPENROUTER_API_KEY) return ''
  const whisperForm = new FormData()
  whisperForm.append('model', 'openai/whisper-1')
  whisperForm.append('language', (process.env.DEEPGRAM_LANGUAGE || 'es').slice(0, 2))
  whisperForm.append('file', new Blob([new Uint8Array(audioBuffer)], { type: mimeType }), 'chunk.webm')
  const res = await fetch(TRANSCRIBE_BASE, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}` },
    body: whisperForm,
  })
  if (!res.ok) return ''
  const data = await res.json()
  return data.text || ''
}

/**
 * Local Whisper (tools/stt-local, `npm run stt`): free, private, ~1-2 s per sentence on the CPU.
 * Returns null when it isn't running or fails, so the caller moves on to Deepgram.
 * A service that is down is skipped for 30 s instead of costing a timeout per sentence.
 */
let localDownUntil = 0
async function localWhisper(audio: Buffer, mime: string, language: string, prompt: string): Promise<{ text: string; ms: number } | null> {
  const base = process.env.STT_LOCAL_URL
  if (!base || Date.now() < localDownUntil) return null
  try {
    const qs = new URLSearchParams({ lang: language.slice(0, 2), ...(prompt ? { prompt } : {}) })
    const res = await fetch(`${base.replace(/\/$/, '')}/transcribe?${qs}`, {
      method: 'POST',
      headers: { 'Content-Type': mime },
      body: new Uint8Array(audio),
      signal: AbortSignal.timeout(12000),
    })
    if (!res.ok) throw new Error(String(res.status))
    const data = await res.json()
    return { text: String(data.text || '').trim(), ms: Number(data.ms) || 0 }
  } catch {
    localDownUntil = Date.now() + 30000
    return null
  }
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData()
    const audioFile = formData.get('audio') as File | null
    if (!audioFile) {
      return NextResponse.json({ error: 'No audio file provided' }, { status: 400 })
    }

    const mimeType = audioFile.type || 'audio/webm'
    const cleanMime = mimeType.split(';')[0].trim() || 'audio/webm'
    const audioBuffer = Buffer.from(await audioFile.arrayBuffer())

    // nova-2 defaults to English; Fran's meetings are in Spanish. Override per request or via env.
    const requestedLang = String(formData.get('language') || '').trim()
    const language = /^[a-z]{2}(-[A-Z]{2})?$/.test(requestedLang)
      ? requestedLang
      : process.env.DEEPGRAM_LANGUAGE || 'es'

    // 1) local Whisper, primed with names it would otherwise misspell (business, client)
    const prompt = String(formData.get('prompt') || '').slice(0, 300)
    const local = await localWhisper(audioBuffer, cleanMime, language, prompt)
    if (local) {
      return NextResponse.json({ text: local.text, confidence: 0.9, words: [], source: 'local', ms: local.ms })
    }

    // 2) Deepgram, 3) cloud Whisper
    const apiKey = process.env.DEEPGRAM_API_KEY
    if (!apiKey) {
      const fallback = await fallbackWhisper(audioBuffer, mimeType)
      if (fallback) return NextResponse.json({ text: fallback, confidence: 0, words: [], fallback: 'whisper' })
      return NextResponse.json({ error: 'No STT available: start the local one (npm run stt) or set DEEPGRAM_API_KEY' }, { status: 400 })
    }

    const params = new URLSearchParams({
      model: 'nova-2',
      language,
      smart_format: 'true',
      punctuate: 'true',
      utterances: 'true',
    })

    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 10000)

    const res = await fetch(`${DEEPGRAM_BASE}?${params}`, {
      method: 'POST',
      headers: {
        Authorization: `Token ${apiKey}`,
        'Content-Type': cleanMime,
      },
      body: audioBuffer,
      signal: controller.signal,
    })
    clearTimeout(timeout)

    if (!res.ok) {
      const errText = await res.text()
      console.error('[stt] Deepgram returned', res.status, errText.slice(0, 200))
      const fallback = await fallbackWhisper(audioBuffer, mimeType)
      if (fallback) {
        return NextResponse.json({ text: fallback, confidence: 0, words: [], fallback: 'whisper' })
      }
      return NextResponse.json({ error: `Deepgram error: ${errText.slice(0, 200)}` }, { status: 500 })
    }

    const data = await res.json()
    const channel = data.results?.channels?.[0]
    const alternative = channel?.alternatives?.[0]
    const text = alternative?.transcript?.trim()

    if (!text) {
      const fallback = await fallbackWhisper(audioBuffer, mimeType)
      if (fallback) {
        return NextResponse.json({ text: fallback, confidence: 0, words: [], fallback: 'whisper' })
      }
    }

    return NextResponse.json({
      text: text || '',
      confidence: alternative?.confidence || 0,
      words: alternative?.words || [],
    })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'STT failed'
    console.error('[stt]', msg)
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
