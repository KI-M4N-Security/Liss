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

export async function POST(req: NextRequest) {
  try {
    const apiKey = process.env.DEEPGRAM_API_KEY
    if (!apiKey) {
      return NextResponse.json({ error: 'Deepgram API key not configured' }, { status: 400 })
    }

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
