import { NextRequest, NextResponse } from 'next/server'
import { querySimilar } from '@/lib/rag'
import { createSupabaseWithToken } from '@/lib/supabase'
import { getMode } from '@/lib/modes'
import { decodeBusinessHeader, profileToPrompt, DEFAULT_BUSINESS_PROFILE } from '@/lib/businessProfile'
import {
  buildQuestionDetectionPrompt,
  buildAnswerPrompt,
  buildFollowUpPrompt,
  buildImprovementsPrompt,
  buildPrepQuestionsPrompt,
  buildCallSummaryPrompt,
  buildInvestorBriefPrompt,
  buildSalesDetectionPrompt,
  buildSalesAnswerPrompt,
  buildCoveragePrompt,
  buildNextMovePrompt,
  buildScorecardPrompt,
  buildBriefPrompt,
  buildProposalPrompt,
  buildSalesFollowUpPrompt,
} from '@/lib/prompts'

const OPENROUTER_BASE = 'https://openrouter.ai/api/v1'

async function callLLM(messages: { role: string; content: string }[], apiKey: string, model: string) {
  const res = await fetch(`${OPENROUTER_BASE}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
      'HTTP-Referer': 'https://liss.app',
      'X-Title': 'Liss',
    },
    body: JSON.stringify({
      model,
      messages,
      max_tokens: 2048,
      temperature: 0.7,
    }),
  })

  if (!res.ok) {
    const err = await res.text()
    throw new Error(`LLM error: ${err}`)
  }

  const data = await res.json()
  const content = data.choices?.[0]?.message?.content
  if (!content) {
    throw new Error(`OpenRouter returned unexpected response: ${JSON.stringify(data).slice(0, 200)}`)
  }
  return content
}

// LLMs often wrap JSON in ```fences``` or add prose. Extract and parse the first JSON value robustly.
function safeJsonParse<T = unknown>(raw: string): T | null {
  if (!raw) return null
  let s = raw.trim()
  // strip code fences
  s = s.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim()
  try {
    return JSON.parse(s) as T
  } catch {
    // find first balanced-looking object or array
    const match = s.match(/\{[\s\S]*\}/) || s.match(/\[[\s\S]*\]/)
    if (match) {
      try {
        return JSON.parse(match[0]) as T
      } catch {
        return null
      }
    }
    return null
  }
}

interface EvidenceContext {
  content: string
}

interface ChunkContextRow {
  content: string
  documents?: {
    title?: string | null
  } | null
}

function getConfig(req: NextRequest) {
  const apiKey = req.headers.get('x-api-key') || process.env.OPENROUTER_API_KEY || ''
  const model = req.headers.get('x-model') || 'openrouter/free'
  return { apiKey, model }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { apiKey, model } = getConfig(req)
    const { action } = body
    const accessToken = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')

    // Sales context: meeting mode + persistent business profile.
    const mode = getMode(body.mode)
    const bizProfile = decodeBusinessHeader(req.headers.get('x-business')) || DEFAULT_BUSINESS_PROFILE
    const businessPrompt = profileToPrompt(bizProfile)
    const isSales = mode.recapType !== 'investor'

    if (!apiKey) {
      return NextResponse.json(
        { error: 'No API key configured. Add your OpenRouter key in Settings.' },
        { status: 400 }
      )
    }

    switch (action) {
      case 'test': {
        await callLLM(
          [{ role: 'user', content: 'Reply with just: ok' }],
          body.config?.apiKey || apiKey,
          body.config?.model || model
        )
        return NextResponse.json({ ok: true })
      }

      case 'detect': {
        const { text } = body

        if (isSales) {
          const prompt = buildSalesDetectionPrompt(mode, text)
          const response = await callLLM([{ role: 'user', content: prompt }], apiKey, model)
          const parsed = safeJsonParse<{ detected?: boolean; type?: string; text?: string; category?: string }>(response)
          if (parsed && parsed.detected) {
            return NextResponse.json({
              detected: true,
              question: true, // back-compat for older clients
              type: parsed.type || 'question',
              text: parsed.text || text,
              category: parsed.category || 'otro',
            })
          }
          return NextResponse.json({ detected: false, question: false })
        }

        const prompt = buildQuestionDetectionPrompt(text)
        const response = await callLLM([{ role: 'user', content: prompt }], apiKey, model)
        const parsed = safeJsonParse(response)
        return NextResponse.json(parsed ?? { question: false })
      }

      case 'answer': {
        const { question, category, itemType } = body
        const userId = req.headers.get('x-user-id') || ''

        let contextChunks: string[] = []
        if (userId) {
          try {
            const evidence = await querySimilar(question, userId, 5, apiKey, accessToken)
            contextChunks = evidence.map((e: EvidenceContext) => e.content)
          } catch {
            // Fallback: continue without context
          }
        }

        const prompt = isSales
          ? buildSalesAnswerPrompt(mode, question, category || 'otro', contextChunks, businessPrompt, itemType || 'question')
          : buildAnswerPrompt(question, category || 'other', contextChunks)
        const response = await callLLM([{ role: 'user', content: prompt }], apiKey, model)

        const sections: string[] = response.split(/\n(?=SHORT_ANSWER:|STRONG_ANSWER:|FOLLOW_UP:|RED_FLAGS:|KEY_EVIDENCE:)/)

        function extract(label: string): string {
          const block = sections.find((s: string) => s.startsWith(label))
          if (!block) return ''
          return block.slice(label.length).trim().split(/\n(?=STRONG_ANSWER:|FOLLOW_UP:|RED_FLAGS:|KEY_EVIDENCE:)/)[0].trim()
        }

        function extractList(label: string): string[] {
          const block = sections.find((s: string) => s.startsWith(label))
          if (!block) return []
          const content = block.slice(label.length).trim().split(/\n(?=STRONG_ANSWER:|FOLLOW_UP:|RED_FLAGS:|KEY_EVIDENCE:)/)[0].trim()
          return content.split('\n').map((l: string) => l.replace(/^-\s*/, '')).filter(Boolean)
        }

        return NextResponse.json({
          shortAnswer: extract('SHORT_ANSWER:'),
          strongAnswer: extract('STRONG_ANSWER:'),
          followUpQuestion: extract('FOLLOW_UP:'),
          redFlags: extractList('RED_FLAGS:'),
          keyEvidence: extractList('KEY_EVIDENCE:'),
        })
      }

      case 'coverage': {
        // Which objective-checklist items are covered so far.
        const { transcript } = body
        if (!transcript || !isSales) return NextResponse.json({ covered: [] })
        const prompt = buildCoveragePrompt(mode, transcript)
        const response = await callLLM([{ role: 'user', content: prompt }], apiKey, model)
        const parsed = safeJsonParse<{ covered?: string[] }>(response)
        return NextResponse.json({ covered: Array.isArray(parsed?.covered) ? parsed!.covered : [] })
      }

      case 'next_move': {
        const { transcript, pending } = body
        const prompt = buildNextMovePrompt(mode, transcript || '', Array.isArray(pending) ? pending : [], businessPrompt)
        const response = await callLLM([{ role: 'user', content: prompt }], apiKey, model)
        return NextResponse.json({ move: (response || '').trim().replace(/^["']|["']$/g, '') })
      }

      case 'recap': {
        // Mode-specific after-meeting artifact.
        const { transcript } = body
        if (mode.recapType === 'scorecard') {
          const response = await callLLM([{ role: 'user', content: buildScorecardPrompt(mode, transcript || '', businessPrompt) }], apiKey, model)
          return NextResponse.json({ type: 'scorecard', data: safeJsonParse(response) ?? {} })
        }
        if (mode.recapType === 'brief') {
          const response = await callLLM([{ role: 'user', content: buildBriefPrompt(mode, transcript || '', businessPrompt) }], apiKey, model)
          return NextResponse.json({ type: 'brief', data: safeJsonParse(response) ?? {} })
        }
        // proposal (cierre) — default sales recap
        const response = await callLLM([{ role: 'user', content: buildProposalPrompt(mode, transcript || '', businessPrompt) }], apiKey, model)
        return NextResponse.json({ type: 'proposal', data: safeJsonParse(response) ?? {} })
      }

      case 'feedback': {
        const { question, answer } = body
        const prompt = `You are a fundraising coach. A founder answered this investor question: "${question}"

Their answer: "${answer}"

Provide constructive, specific feedback. Focus on:
1. What they did well
2. What's missing (metrics, evidence, clarity)
3. How to improve
4. A suggested better version (2-3 sentences)

Be direct and actionable. Keep feedback under 150 words.`

        const response = await callLLM(
          [{ role: 'user', content: prompt }],
          apiKey,
          model
        )

        return NextResponse.json({ feedback: response })
      }

      case 'generate_followup': {
        const { questions, investor_name, investor_firm, summary } = body
        const prompt = isSales
          ? buildSalesFollowUpPrompt(mode, summary || questions || '', businessPrompt)
          : buildFollowUpPrompt(questions, investor_name || 'the investor', investor_firm || '')
        const response = await callLLM(
          [{ role: 'user', content: prompt }],
          apiKey,
          model
        )
        return NextResponse.json({ email: response })
      }

      case 'generate_improvements': {
        const { questions } = body
        const prompt = buildImprovementsPrompt(questions || '')
        const response = await callLLM(
          [{ role: 'user', content: prompt }],
          apiKey,
          model
        )
        return NextResponse.json({ improvements: response })
      }

      case 'generate_prep_questions': {
        const { company_stage } = body
        const userId = req.headers.get('x-user-id') || ''

        let context = ''
        if (userId) {
          try {
            const supabase = createSupabaseWithToken(accessToken)
            const { data: docs } = await supabase
              .from('document_chunks')
              .select('content, documents!inner(title, user_id)')
              .eq('documents.user_id', userId)
              .limit(5)
            if (docs) {
              context = (docs as ChunkContextRow[]).map((d) => d.content).join('\n').slice(0, 3000)
            }
          } catch {}
        }

        const prompt = buildPrepQuestionsPrompt(context || 'No documents uploaded yet.', company_stage || 'early-stage')
        const response = await callLLM(
          [{ role: 'user', content: prompt }],
          apiKey,
          model
        )

        const parsed = safeJsonParse(response)
        if (parsed) return NextResponse.json({ questions: parsed })
        return NextResponse.json({
          questions: [
            { category: 'defensibility', question: 'What is your competitive moat?' },
            { category: 'traction', question: 'What is your current MRR and growth rate?' },
            { category: 'team', question: 'Why is your team uniquely positioned?' },
            { category: 'market', question: 'How big is your TAM and how will you capture it?' },
            { category: 'financials', question: 'What are your unit economics?' },
            { category: 'business_model', question: 'How do you make money?' },
          ],
        })
      }

      case 'generate_summary': {
        const { questions, transcript } = body
        const prompt = buildCallSummaryPrompt(questions || '', transcript || '')
        const response = await callLLM(
          [{ role: 'user', content: prompt }],
          apiKey,
          model
        )

        const parsed = safeJsonParse(response)
        if (parsed) return NextResponse.json(parsed)
        return NextResponse.json({
          summary: 'Call covered the main topics discussed. Review the transcript for details.',
          keyNumbers: [],
          sentiment: 'neutral',
        })
      }

      case 'prep_brief': {
        const { investor_name, firm, check_size, thesis, stage } = body
        const userId = req.headers.get('x-user-id') || ''

        let context = ''
        if (userId) {
          try {
            const supabase = createSupabaseWithToken(accessToken)
            const { data: docs } = await supabase
              .from('document_chunks')
              .select('content, documents!inner(title, user_id)')
              .eq('documents.user_id', userId)
              .limit(5)
            if (docs) {
              context = (docs as ChunkContextRow[]).map((d) => d.content).join('\n').slice(0, 3000)
            }
          } catch {}
        }

        const prompt = buildInvestorBriefPrompt(
          investor_name || 'the investor',
          firm || '',
          check_size || '',
          thesis || '',
          stage || '',
          context || 'No documents uploaded yet.'
        )
        const response = await callLLM(
          [{ role: 'user', content: prompt }],
          apiKey,
          model
        )

        const parsed = safeJsonParse(response)
        if (parsed) return NextResponse.json(parsed)
        return NextResponse.json({
          talkingPoints: ['Highlight your traction and growth metrics', 'Emphasize your team\'s domain expertise', 'Show clear path to profitability'],
          dangerZones: ['Avoid overestimating TAM', 'Be honest about competitive threats'],
          suggestedAsk: 'Based on your stage, a $500k-$1M raise at appropriate valuation',
          mutualFit: 'Strong alignment if they invest in your space',
        })
      }

      default:
        return NextResponse.json({ error: 'Unknown action' }, { status: 400 })
    }
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Unknown error' }, { status: 500 })
  }
}
