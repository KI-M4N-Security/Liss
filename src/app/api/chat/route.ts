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
  buildThreeDRecapPrompt,
  buildProposalDocPrompt,
  buildCoachPrompt,
  buildClientPrepPrompt,
  type SalesContext,
  buildBriefPrompt,
  buildProposalPrompt,
  buildSalesFollowUpPrompt,
} from '@/lib/prompts'

import {
  chatComplete,
  configProblem,
  resolveLLMConfig,
  safeJsonParse,
  type LLMConfig,
} from '@/lib/llmServer'
import { groundRecapStory, GATE_MOVES, askedQuestions, isEchoedInstruction, isRepeatQuestion, normalizeThreeD, quoteInTranscript, groundThreeD, detectGates, DETERMINISTIC_GATES, LATE_MOVE, FRAME_LINE, clientPhrases, clientText } from '@/lib/salesMethod'

function clip(v: unknown, max: number): string {
  return typeof v === 'string' ? v.slice(0, max) : ''
}

function strList(v: unknown, maxItems: number, maxLen = 200): string[] {
  return Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x.trim()).slice(0, maxItems).map((x: string) => x.slice(0, maxLen)) : []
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

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { action } = body
    const accessToken = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')

    // LLM: OpenRouter or local Ollama (Nemotron), resolved per request.
    const testOverride: Partial<LLMConfig> | undefined =
      action === 'test' && body.config
        ? { provider: body.config.provider, apiKey: body.config.apiKey, model: body.config.model }
        : undefined
    const llmConfig = resolveLLMConfig(req, testOverride)
    const apiKey = llmConfig.apiKey
    type Msg = { role: 'system' | 'user' | 'assistant'; content: string }
    const callLLM = (messages: Msg[], opts?: { json?: boolean; maxTokens?: number; temperature?: number }) =>
      chatComplete(llmConfig, messages, opts)

    // Sales context: meeting mode + persistent business profile + catalog + client dossier.
    const mode = getMode(body.mode)
    const bizProfile = decodeBusinessHeader(req.headers.get('x-business')) || DEFAULT_BUSINESS_PROFILE
    const salesCtx: SalesContext = {
      businessPrompt: profileToPrompt(bizProfile),
      solutionsPrompt: clip(body.ctx?.solutions, 6000),
      clientPrompt: clip(body.ctx?.client, 3000),
    }
    const businessPrompt = [salesCtx.businessPrompt, salesCtx.solutionsPrompt, salesCtx.clientPrompt].filter(Boolean).join('\n\n')
    const isSales = mode.recapType !== 'investor'

    const problem = configProblem(llmConfig)
    if (problem) {
      return NextResponse.json({ error: problem }, { status: 400 })
    }

    switch (action) {
      case 'test': {
        const reply = await callLLM([{ role: 'user', content: 'Reply with just: ok' }], { maxTokens: 20 })
        return NextResponse.json({ ok: true, provider: llmConfig.provider, model: llmConfig.model, reply: reply.slice(0, 40) })
      }

      case 'coach': {
        // Unified live coach tick: phase, checkpoints, 3D, questions, mirroring, solution, next move.
        const { transcript, franTalkPct, minutes } = body
        if (!isSales || !transcript || !String(transcript).trim()) return NextResponse.json({ empty: true })
        const prompt = buildCoachPrompt(mode, String(transcript), salesCtx, {
          franTalkPct: typeof franTalkPct === 'number' ? Math.round(franTalkPct) : null,
          minutes: Math.max(0, Math.round(Number(minutes) || 0)),
        })
        const response = await callLLM([{ role: 'user', content: prompt }], { json: true, maxTokens: 900, temperature: 0.3 })
        const p = safeJsonParse<Record<string, unknown>>(response) || {}
        const validIds = new Set(mode.objectives.map((o) => o.id))
        const sol = (p.solution && typeof p.solution === 'object' ? p.solution : {}) as Record<string, unknown>

        // Checkpoints: per-id booleans (reliable on small models) + legacy id list + what the call already had.
        const checks = (p.checks && typeof p.checks === 'object' ? p.checks : {}) as Record<string, unknown>
        // A checkpoint counts only with a quote that really is in the conversation.
        // The "síes" (frame, pain recap, priority, date, budget, decisor, close) come from the conversation itself.
        const gates = detectGates(String(transcript))
        const coveredSet = new Set<string>([
          ...Object.entries(checks)
            .filter(([k, v]) => !DETERMINISTIC_GATES.has(k) && quoteInTranscript(v, String(transcript)))
            .map(([k]) => k),
          ...gates,
          ...strList(body.covered, 20, 40),
        ])
        const covered = mode.objectives.map((o) => o.id).filter((id) => coveredSet.has(id) && validIds.has(id))

        // Never suggest what Fran already asked.
        const asked = [
          ...askedQuestions(String(transcript)),
          ...(clientText(String(transcript)).match(/[¿]?[^.?!¿]*\?/g) || []).map((q) => q.trim()),
        ]
        const questions = Array.isArray(p.questions)
          ? (p.questions as Record<string, unknown>[])
              .filter((q) => q && typeof q.q === 'string' && q.q.trim() && !isRepeatQuestion(q.q, asked))
              .slice(0, 3)
              .map((q) => ({ q: clip(q.q, 200), why: clip(q.why, 120), target: clip(q.target, 20) || 'contexto' }))
          : []

        // The method decides the next move when the next missing checkpoint is a "sí" gate.
        const nextObjective = mode.objectives.find((o) => !coveredSet.has(o.id))
        const gateMove = nextObjective?.yes
          ? GATE_MOVES[nextObjective.id]
          : // a small model loves to jump to "book the proposal": keep it on the current checkpoint
            nextObjective && !['presupuesto', 'decisor', 'siguiente'].includes(nextObjective.id) && LATE_MOVE.test(String(p.move || ''))
            ? `Antes de avanzar: ${nextObjective.label.toLowerCase()}. ${nextObjective.hint}`
            : ''
        const nextPhase = nextObjective?.phase

        return NextResponse.json({
          phase: nextPhase || (covered.length === mode.objectives.length ? (mode.phases?.slice(-1)[0] ?? 'f4') : ['f1', 'f2', 'f3', 'f4'].includes(String(p.phase)) ? p.phase : null),
          covered,
          threeD: groundThreeD(normalizeThreeD(p.threeD), String(transcript)),
          questions,
          reinforce: strList(p.reinforce, 2),
          mirror: clientPhrases(strList(p.mirror, 10, 120), String(transcript), 6),
          solution: { id: clip(sol.id, 60), fit: Math.max(0, Math.min(100, Number(sol.fit) || 0)), why: clip(sol.why, 200) },
          alert: isEchoedInstruction(clip(p.alert, 200)) ? '' : clip(p.alert, 200),
          move: gateMove || (isEchoedInstruction(clip(p.move, 200)) ? '' : clip(p.move, 200)),
          franTalk: Number.isFinite(Number(p.franTalk)) ? Math.max(0, Math.min(100, Math.round(Number(p.franTalk)))) : null,
        })
      }

      case 'prep_client': {
        // Dossier → opener, 7 striking questions, 3D hypothesis, best-fit solution.
        const response = await callLLM([{ role: 'user', content: buildClientPrepPrompt(mode, salesCtx) }], { json: true, maxTokens: 1400, temperature: 0.5 })
        const p = safeJsonParse<Record<string, unknown>>(response)
        if (!p) return NextResponse.json({ error: 'La IA no devolvió una preparación válida. Inténtalo de nuevo.' }, { status: 502 })
        const hyp = (p.hypothesis && typeof p.hypothesis === 'object' ? p.hypothesis : {}) as Record<string, unknown>
        return NextResponse.json({
          fitSolutionId: clip(p.fitSolutionId, 60),
          fitWhy: clip(p.fitWhy, 300),
          hypothesis: { dolor: clip(hyp.dolor, 300), dinero: clip(hyp.dinero, 300), deseo: clip(hyp.deseo, 300) },
          // Connection from the model + Fran's frame verbatim (F1: duración, preguntas primero, ¿te parece bien?).
          opener: [clip(p.hook || p.opener, 260), FRAME_LINE].filter(Boolean).join(' '),
          questions: Array.isArray(p.questions)
            ? (p.questions as Record<string, unknown>[])
                .filter((q) => q && typeof q.q === 'string')
                .filter((q, i, arr) => {
                  // no two questions opening the same way ("¿Qué harías si…" ×3)
                  const head = (s: unknown) => String(s).toLowerCase().replace(/[¿?¡!,.]/g, '').split(/\s+/).slice(0, 3).join(' ')
                  return arr.findIndex((o) => head(o.q) === head(q.q)) === i
                })
                .slice(0, 9)
                .map((q) => ({ q: clip(q.q, 240), why: clip(q.why, 160), target: clip(q.target, 20) || 'contexto' }))
            : [],
          reinforce: strList(p.reinforce, 4),
          avoid: strList(p.avoid, 4),
          valueProof: clip(p.valueProof, 300),
          generatedAt: new Date().toISOString(),
        })
      }

      case 'detect': {
        const { text } = body

        if (isSales) {
          const prompt = buildSalesDetectionPrompt(mode, text)
          const response = await callLLM([{ role: 'user', content: prompt }], { json: true, maxTokens: 200, temperature: 0.2 })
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
        const response = await callLLM([{ role: 'user', content: prompt }])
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
        const response = await callLLM([{ role: 'user', content: prompt }])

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
        const response = await callLLM([{ role: 'user', content: prompt }], { json: true, maxTokens: 200, temperature: 0.2 })
        const parsed = safeJsonParse<{ covered?: string[] }>(response)
        return NextResponse.json({ covered: Array.isArray(parsed?.covered) ? parsed!.covered : [] })
      }

      case 'next_move': {
        const { transcript, pending } = body
        const prompt = buildNextMovePrompt(mode, transcript || '', Array.isArray(pending) ? pending : [], businessPrompt)
        const response = await callLLM([{ role: 'user', content: prompt }], { maxTokens: 80 })
        return NextResponse.json({ move: (response || '').trim().replace(/^["']|["']$/g, '') })
      }

      case 'recap': {
        // Mode-specific after-meeting artifact.
        const { transcript } = body
        if (mode.recapType === 'scorecard') {
          // Qualification → the 3D verdict (Dolor, Dinero, Deseo) + best solution + client vocabulary.
          const response = await callLLM([{ role: 'user', content: buildThreeDRecapPrompt(mode, transcript || '', salesCtx) }], { json: true, maxTokens: 1500, temperature: 0.3 })
          const p = safeJsonParse<Record<string, unknown>>(response) || {}
          const sol = (p.solution && typeof p.solution === 'object' ? p.solution : {}) as Record<string, unknown>
          const threeD = groundThreeD(normalizeThreeD(p.threeD), String(transcript))
          const ready = threeD.dolor.level >= 2 && threeD.dinero.level >= 2 && threeD.deseo.level >= 2
          const rawVerdict = String(p.verdict || '').toUpperCase()
          const story = groundRecapStory(
            { situationA: clip(p.situationA, 300), situationB: clip(p.situationB, 300), objections: strList(p.objections, 5, 200) },
            String(transcript || ''),
          )
          return NextResponse.json({
            type: 'threed',
            data: {
              threeD,
              // The rule decides, not the model's mood: all 3D ≥ 2 → proposal.
              verdict: ready ? 'PROPUESTA' : rawVerdict === 'DESCARTAR' ? 'DESCARTAR' : 'NUTRIR',
              reasons: strList(p.reasons, 3, 300),
              situationA: story.situationA,
              situationB: story.situationB,
              solution: { id: clip(sol.id, 60), why: clip(sol.why, 400), angle: clip(sol.angle, 500) },
              vocabulary: clientPhrases(strList(p.vocabulary, 16, 120), String(transcript || ''), 10),
              decisores: clip(p.decisores, 300),
              objections: story.objections,
              nextStep: clip(p.nextStep, 300),
              followUpMessage: clip(p.followUpMessage, 1200),
            },
          })
        }
        if (mode.recapType === 'brief') {
          const response = await callLLM([{ role: 'user', content: buildBriefPrompt(mode, transcript || '', businessPrompt) }], { json: true, maxTokens: 1500 })
          return NextResponse.json({ type: 'brief', data: safeJsonParse(response) ?? {} })
        }
        // proposal (cierre) — default sales recap
        const response = await callLLM([{ role: 'user', content: buildProposalPrompt(mode, transcript || '', businessPrompt) }], { json: true, maxTokens: 1500 })
        return NextResponse.json({ type: 'proposal', data: safeJsonParse(response) ?? {} })
      }

      case 'proposal_doc': {
        // One-pager from the dossier: the client's story in their words + the catalog's facts.
        const solutionId = clip(body.solutionId, 60)
        const response = await callLLM([{ role: 'user', content: buildProposalDocPrompt(salesCtx, solutionId) }], { json: true, maxTokens: 900, temperature: 0.4 })
        const p = safeJsonParse<Record<string, unknown>>(response) || {}
        const plan = Array.isArray(p.plan)
          ? p.plan
              .filter((x): x is Record<string, unknown> => !!x && typeof x === 'object')
              .slice(0, 4)
              .map((x) => ({ title: clip(x.title, 80), detail: clip(x.detail, 300) }))
              .filter((x) => x.title || x.detail)
          : []
        return NextResponse.json({
          doc: {
            headline: clip(p.headline, 140),
            today: clip(p.today, 600),
            goal: clip(p.goal, 400),
            plan,
            why: strList(p.why, 3, 260),
            answers: strList(p.answers, 2, 300),
            next: clip(p.next, 260),
          },
        })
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
          [{ role: 'user', content: prompt }])

        return NextResponse.json({ feedback: response })
      }

      case 'generate_followup': {
        const { questions, investor_name, investor_firm, summary } = body
        const prompt = isSales
          ? buildSalesFollowUpPrompt(mode, summary || questions || '', businessPrompt)
          : buildFollowUpPrompt(questions, investor_name || 'the investor', investor_firm || '')
        const response = await callLLM(
          [{ role: 'user', content: prompt }])
        return NextResponse.json({ email: response })
      }

      case 'generate_improvements': {
        const { questions } = body
        const prompt = buildImprovementsPrompt(questions || '')
        const response = await callLLM(
          [{ role: 'user', content: prompt }])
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
          [{ role: 'user', content: prompt }])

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
          [{ role: 'user', content: prompt }])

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
          [{ role: 'user', content: prompt }])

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
