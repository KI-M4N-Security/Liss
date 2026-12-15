import { NextRequest, NextResponse } from 'next/server'
import { transcribe } from '@/lib/sttChain'

export const runtime = 'nodejs'

// One self-contained audio segment in → text out. The provider order (local Whisper → Groq free
// tier → Deepgram credit → OpenRouter) and the skip-on-failure rules live in lib/sttChain.
export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData()
    const audioFile = formData.get('audio') as File | null
    if (!audioFile) {
      return NextResponse.json({ error: 'No audio file provided' }, { status: 400 })
    }

    const mime = (audioFile.type || 'audio/webm').split(';')[0].trim() || 'audio/webm'
    const audio = Buffer.from(await audioFile.arrayBuffer())

    // Fran's meetings are in Spanish. Override per request or via env.
    const requestedLang = String(formData.get('language') || '').trim()
    const language = /^[a-z]{2}(-[A-Z]{2})?$/.test(requestedLang)
      ? requestedLang
      : process.env.DEEPGRAM_LANGUAGE || 'es'

    // primed with names the model would otherwise misspell (business, client, catalog)
    const prompt = String(formData.get('prompt') || '').slice(0, 300)

    const r = await transcribe({ audio, mime, language, prompt })
    if ('error' in r) {
      // "not configured" keeps the wording the call page uses to switch to the browser recognizer
      const none = r.error.startsWith('Sin transcripción:')
      return NextResponse.json({ error: none ? `STT not configured. ${r.error}` : r.error }, { status: none ? 400 : 503 })
    }
    return NextResponse.json({ text: r.text, confidence: r.confidence, words: r.words || [], source: r.source, ms: r.ms })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'STT failed'
    console.error('[stt]', msg)
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
