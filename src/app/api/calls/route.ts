import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseWithToken } from '@/lib/supabase'

export async function GET(req: NextRequest) {
  try {
    const accessToken = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
    const supabase = createSupabaseWithToken(accessToken)
    const userId = req.headers.get('x-user-id') || req.nextUrl.searchParams.get('user_id')
    
    let query = supabase.from('calls').select('*').order('created_at', { ascending: false })
    
    if (userId) {
      query = query.eq('user_id', userId)
    }

    const { data, error } = await query
    if (error) throw error
    return NextResponse.json({ calls: data })
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Unknown error' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const accessToken = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
    const supabase = createSupabaseWithToken(accessToken)
    const body = await req.json()
    const { user_id, investor_name, investor_firm, meeting_type, business_name, business_type, preview_url } = body

    // Try with the sales-copilot columns; if the migration hasn't been run yet,
    // the unknown-column insert fails — fall back to the minimal insert so the app keeps working.
    const full = {
      user_id,
      investor_name,
      investor_firm,
      status: 'live',
      meeting_type: meeting_type || null,
      business_name: business_name || null,
      business_type: business_type || null,
      preview_url: preview_url || null,
    }

    let { data, error } = await supabase.from('calls').insert(full).select().single()

    if (error) {
      const retry = await supabase
        .from('calls')
        .insert({ user_id, investor_name, investor_firm, status: 'live' })
        .select()
        .single()
      data = retry.data
      error = retry.error
    }

    if (error) throw error
    return NextResponse.json({ call: data })
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Unknown error' }, { status: 500 })
  }
}
