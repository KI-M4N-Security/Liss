import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseWithToken } from '@/lib/supabase'

const OPENROUTER_BASE = 'https://openrouter.ai/api/v1'

async function getEmbedding(text: string, apiKey: string): Promise<number[]> {
  const models = ['text-embedding-3-small', 'text-embedding-ada-002']

  for (const model of models) {
    try {
      const res = await fetch(`${OPENROUTER_BASE}/embeddings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
        },
        body: JSON.stringify({ model, input: text }),
      })

      if (!res.ok) continue

      const data = await res.json()
      return data.data[0].embedding
    } catch {
      continue
    }
  }

  throw new Error('Embedding failed: OpenRouter did not return a valid embedding for any model.')
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const apiKey = req.headers.get('x-api-key') || process.env.OPENROUTER_API_KEY || ''
    const accessToken = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
    const supabase = createSupabaseWithToken(accessToken)

    switch (body.action) {
      case 'process': {
        const { documentId, text } = body
        if (!apiKey) {
          return NextResponse.json({ error: 'No API key configured for embeddings.' }, { status: 400 })
        }
        const chunks = chunkText(text)

        for (let i = 0; i < chunks.length; i++) {
          const embedding = await getEmbedding(chunks[i], apiKey)

          const { error } = await supabase.from('document_chunks').insert({
            document_id: documentId,
            content: chunks[i],
            embedding,
            metadata: { chunk_index: i },
          })

          if (error) throw error
        }

        await supabase.from('documents').update({ status: 'ready' }).eq('id', documentId)

        return NextResponse.json({ ok: true })
      }

      case 'embed': {
        const { text } = body
        if (!apiKey) {
          return NextResponse.json({ error: 'No API key configured for embeddings.' }, { status: 400 })
        }
        const embedding = await getEmbedding(text, apiKey)
        return NextResponse.json({ embedding })
      }

      default:
        return NextResponse.json({ error: 'Unknown action' }, { status: 400 })
    }
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Unknown error' }, { status: 500 })
  }
}

const CHUNK_SIZE = 800

function chunkText(text: string): string[] {
  const chunks: string[] = []
  const sentences = text.match(/[^.!?\n]+[.!?\n]*/g) || [text]
  let current = ''

  for (const sentence of sentences) {
    if ((current + sentence).length > CHUNK_SIZE && current.length > 0) {
      chunks.push(current.trim())
      current = sentence
    } else {
      current += sentence
    }
  }

  if (current.trim()) chunks.push(current.trim())
  return chunks
}
