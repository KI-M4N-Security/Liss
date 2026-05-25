import { NextRequest, NextResponse } from 'next/server'

const OPENROUTER_BASE = 'https://openrouter.ai/api/v1'

export async function POST(req: NextRequest) {
  try {
    const apiKey = req.headers.get('x-api-key') || process.env.OPENROUTER_API_KEY || ''

    if (!apiKey) {
      return NextResponse.json({ error: 'No API key configured. Add your OpenRouter key in Settings.' }, { status: 400 })
    }

    const formData = await req.formData()
    const audioFile = formData.get('audio') as File | null

    if (!audioFile) {
      return NextResponse.json({ error: 'No audio file provided' }, { status: 400 })
    }

    const whisperForm = new FormData()
    whisperForm.append('model', 'openai/whisper-1')
    whisperForm.append('file', audioFile, 'chunk.webm')

    const res = await fetch(`${OPENROUTER_BASE}/audio/transcriptions`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
      },
      body: whisperForm,
    })

    if (!res.ok) {
      const err = await res.text()
      return NextResponse.json({ error: `Whisper error: ${err}` }, { status: 500 })
    }

    const data = await res.json()
    return NextResponse.json({ text: data.text || '' })
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Transcription failed' }, { status: 500 })
  }
}
