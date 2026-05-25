import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseWithToken } from '@/lib/supabase'

export async function POST(req: NextRequest) {
  try {
    const accessToken = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
    const userId = req.headers.get('x-user-id')
    if (!accessToken || !userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    const supabase = createSupabaseWithToken(accessToken)
    const { question_text } = await req.json()
    if (!question_text) {
      return NextResponse.json({ error: 'No question text provided' }, { status: 400 })
    }

    const keywords = question_text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .split(/\s+/)
      .filter((w: string) => w.length > 2)
      .slice(0, 5)

    const { data, error } = await supabase
      .from('answer_bank')
      .select('*')
      .eq('user_id', userId)

    if (error) throw error

    let bestMatch: { item: Record<string, unknown>; score: number } | null = null
    for (const item of (data || [])) {
      const q = (item.question as string || '').toLowerCase()
      let score = 0
      for (const kw of keywords) {
        if (q.includes(kw)) score += 1
      }
      if (keywords.length > 0) {
        score = score / keywords.length
      }
      if (score > 0 && (!bestMatch || score > bestMatch.score)) {
        bestMatch = { item: item as unknown as Record<string, unknown>, score }
      }
    }

    if (bestMatch && bestMatch.score >= 0.2) {
      return NextResponse.json({ match: bestMatch.item, score: bestMatch.score })
    }
    return NextResponse.json({ match: null })
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Match failed' }, { status: 500 })
  }
}
