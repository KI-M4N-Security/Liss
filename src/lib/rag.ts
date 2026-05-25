import { createSupabaseWithToken, supabase } from './supabase'
import type { EvidenceItem } from '@/types'

const CHUNK_SIZE = 800
const OPENROUTER_BASE = 'https://openrouter.ai/api/v1'

interface MatchDocumentRow {
  id: string
  content: string
  document_id: string
  document_title: string | null
  similarity: number
}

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

async function getEmbedding(text: string, apiKey?: string): Promise<number[]> {
  if (apiKey) {
    const res = await fetch(`${OPENROUTER_BASE}/embeddings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ model: 'text-embedding-3-small', input: text }),
    })

    if (!res.ok) throw new Error('Embedding failed')
    const data = await res.json()
    return data.data[0].embedding
  }

  const res = await fetch('/api/brain', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'embed', text }),
  })

  if (!res.ok) throw new Error('Embedding failed')
  const data = await res.json()
  return data.embedding
}

export async function processDocument(
  documentId: string,
  text: string
): Promise<void> {
  const chunks = chunkText(text)

  for (let i = 0; i < chunks.length; i++) {
    const embedding = await getEmbedding(chunks[i])

    const { error } = await supabase.from('document_chunks').insert({
      document_id: documentId,
      content: chunks[i],
      embedding,
      metadata: { chunk_index: i },
    })

    if (error) throw error
  }

  await supabase
    .from('documents')
    .update({ status: 'ready' })
    .eq('id', documentId)
}

export async function querySimilar(
  query: string,
  userId: string,
  limit = 5,
  apiKey?: string,
  accessToken?: string | null
): Promise<EvidenceItem[]> {
  const embedding = await getEmbedding(query, apiKey)
  const client = accessToken ? createSupabaseWithToken(accessToken) : supabase

  const { data, error } = await client.rpc('match_documents', {
    query_embedding: embedding,
    match_threshold: 0.5,
    match_count: limit,
    p_user_id: userId,
  })

  if (error) throw error

  return ((data || []) as MatchDocumentRow[]).map((row) => ({
    source: row.document_title || 'Untitled',
    content: row.content,
    document_id: row.document_id,
  }))
}

export { chunkText }
