import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseWithToken } from '@/lib/supabase'

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const accessToken = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
    const supabase = createSupabaseWithToken(accessToken)
    const { id } = await params
    const body = await req.json()

    // Partial update: only the fields sent are written (saving a recap must not wipe the transcript).
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() }
    if (body.status === 'live' || body.status === 'completed') patch.status = body.status
    if (typeof body.transcript === 'string') patch.transcript = body.transcript
    if (typeof body.duration_seconds === 'number') patch.duration_seconds = body.duration_seconds
    if (typeof body.summary === 'string') patch.summary = body.summary
    if (Array.isArray(body.objectives)) patch.objectives = body.objectives
    if (body.recap && typeof body.recap === 'object') patch.recap = body.recap

    const { data, error } = await supabase
      .from('calls')
      .update(patch)
      .eq('id', id)
      .select()
      .single()

    if (error) throw error
    return NextResponse.json({ call: data })
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Unknown error' }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const accessToken = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
    const supabase = createSupabaseWithToken(accessToken)
    const { id } = await params

    const { error } = await supabase
      .from('calls')
      .delete()
      .eq('id', id)

    if (error) throw error
    return NextResponse.json({ ok: true })
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Unknown error' }, { status: 500 })
  }
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const accessToken = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
    const supabase = createSupabaseWithToken(accessToken)
    const { id } = await params
    const { data, error } = await supabase
      .from('calls')
      .select('*, call_questions(*)')
      .eq('id', id)
      .single()

    if (error) throw error
    return NextResponse.json({ call: data })
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Unknown error' }, { status: 500 })
  }
}
