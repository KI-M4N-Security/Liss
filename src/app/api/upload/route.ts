import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseWithToken } from '@/lib/supabase'

export async function POST(req: NextRequest) {
  try {
    const accessToken = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
    const supabase = createSupabaseWithToken(accessToken)
    const formData = await req.formData()
    const file = formData.get('file') as File
    const userId = formData.get('userId') as string

    if (!file || !userId) {
      return NextResponse.json({ error: 'Missing file or userId' }, { status: 400 })
    }

    const buffer = Buffer.from(await file.arrayBuffer())
    const path = `${userId}/${Date.now()}-${file.name}`

    const { error: uploadError } = await supabase.storage
      .from('documents')
      .upload(path, buffer, {
        contentType: file.type,
        upsert: false,
      })

    if (uploadError) {
      return NextResponse.json({ error: uploadError.message }, { status: 500 })
    }

    const { data: doc, error: dbError } = await supabase
      .from('documents')
      .insert({
        user_id: userId,
        title: file.name,
        type: file.name.endsWith('.pdf') ? 'deck' :
              file.name.endsWith('.csv') ? 'metrics' :
              file.name.endsWith('.txt') || file.name.endsWith('.md') ? 'notes' : 'other',
        storage_path: path,
        status: 'processing',
      })
      .select()
      .single()

    if (dbError) {
      await supabase.storage.from('documents').remove([path])
      return NextResponse.json({ error: dbError.message }, { status: 500 })
    }

    return NextResponse.json({ document: doc })
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Unknown error' }, { status: 500 })
  }
}
