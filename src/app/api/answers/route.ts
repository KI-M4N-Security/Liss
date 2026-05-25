import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseWithToken } from '@/lib/supabase'

export async function GET(req: NextRequest) {
  try {
    const accessToken = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
    const userId = req.headers.get('x-user-id')
    if (!accessToken || !userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    const supabase = createSupabaseWithToken(accessToken)
    const { data, error } = await supabase
      .from('answer_bank')
      .select('*')
      .eq('user_id', userId)
      .order('category', { ascending: true })
    if (error) throw error
    return NextResponse.json({ answers: data })
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Failed to fetch answers' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const accessToken = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
    const userId = req.headers.get('x-user-id')
    if (!accessToken || !userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    const supabase = createSupabaseWithToken(accessToken)
    const body = await req.json()
    const { data, error } = await supabase
      .from('answer_bank')
      .upsert({
        user_id: userId,
        question: body.question,
        category: body.category || 'other',
        short_answer: body.short_answer || '',
        strong_answer: body.strong_answer || '',
        follow_up_question: body.follow_up_question || '',
        red_flags: body.red_flags || [],
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id,question' })
      .select()
      .single()
    if (error) throw error
    return NextResponse.json({ answer: data })
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Failed to save answer' }, { status: 500 })
  }
}
