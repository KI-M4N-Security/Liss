// Live copilot endpoint — small, fast tasks that all share one prompt prefix (see lib/livePrompt).
//
//   POST {action:'warm'}    reads the call's fixed prefix once, so the first suggestion is instant
//   POST {action:'next_q'}  the next precise question / "sí" sentence            → JSON, ~1 s
//   POST {action:'reply'}   what Fran answers to a client question or objection → streamed text
//   POST {action:'deep'}    checkpoints with quotes, 3D, mirroring, solution    → JSON, background
//   GET                     "listo para llamar": model, STT, free RAM
//
// Every call is cancelled when the browser aborts it: a newer sentence always wins.

import os from 'node:os'
import { NextRequest, NextResponse } from 'next/server'
import { getMode } from '@/lib/modes'
import { decodeBusinessHeader, profileToPrompt, DEFAULT_BUSINESS_PROFILE } from '@/lib/businessProfile'
import { chatComplete, chatStream, configProblem, ollamaStatus, resolveLLMConfig, safeJsonParse } from '@/lib/llmServer'
import { deepTask, liveMessages, nextQuestionTask, replyTask, WARM_TASK, type LiveContext } from '@/lib/livePrompt'
import { linesToTranscript, type LiveLine } from '@/lib/liveMethod'
import { sttRevive, sttStatus } from '@/lib/sttChain'
import {
  DETERMINISTIC_GATES,
  clientPhrases,
  detectGates,
  groundThreeD,
  isEchoedInstruction,
  isRepeatQuestion,
  normalizeThreeD,
  quoteInTranscript,
} from '@/lib/salesMethod'

function clip(v: unknown, max: number): string {
  return typeof v === 'string' ? v.slice(0, max) : ''
}

function strList(v: unknown, maxItems: number, maxLen = 200): string[] {
  return Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x.trim()).slice(0, maxItems).map((x: string) => x.slice(0, maxLen)) : []
}

function parseLines(v: unknown): LiveLine[] {
  if (!Array.isArray(v)) return []
  return v
    .filter((l) => l && typeof l.text === 'string' && l.text.trim())
    .slice(-800)
    .map((l) => ({
      who: l.who === 'fran' ? 'fran' : l.who === 'cliente' ? 'cliente' : 'desconocido',
      text: String(l.text).slice(0, 1200),
    }))
}

export async function POST(req: NextRequest) {
  const started = Date.now()
  const body = await req.json().catch(() => ({}))
  const cfg = resolveLLMConfig(req)
  const problem = configProblem(cfg)
  if (problem) return NextResponse.json({ error: problem }, { status: 400 })

  const mode = getMode(body.mode)
  const biz = decodeBusinessHeader(req.headers.get('x-business')) || DEFAULT_BUSINESS_PROFILE
  const ctx: LiveContext = {
    businessPrompt: profileToPrompt(biz),
    solutionsPrompt: clip(body.ctx?.solutions, 6000),
    clientPrompt: clip(body.ctx?.client, 3000),
  }
  const lines = parseLines(body.lines)
  const transcript = linesToTranscript(lines)
  const signal = req.signal
  const timing = () => ({ 'x-liss-ms': String(Date.now() - started), 'x-liss-model': cfg.model })

  try {
    switch (body.action) {
      case 'warm': {
        await chatComplete(cfg, liveMessages(mode, ctx, lines, WARM_TASK), { maxTokens: 1, temperature: 0, signal })
        return NextResponse.json({ ok: true, ms: Date.now() - started, model: cfg.model }, { headers: timing() })
      }

      case 'next_q': {
        const step = mode.objectives.find((o) => o.id === body.step) || null
        // what Fran already asked, so the suggestion never repeats it
        const asked = lines.filter((l) => l.who === 'fran' && l.text.includes('?')).map((l) => l.text)
        const raw = await chatComplete(cfg, liveMessages(mode, ctx, lines, nextQuestionTask(step?.id ?? null)), {
          json: true, maxTokens: 90, temperature: 0.4, signal,
        })
        const p = safeJsonParse<Record<string, unknown>>(raw) || {}
        const q = clip(p.q, 260).trim()
        if (!q || isEchoedInstruction(q) || (!step?.yes && isRepeatQuestion(q, asked))) {
          return NextResponse.json({ q: '', why: '' }, { headers: timing() })
        }
        return NextResponse.json({ q, why: clip(p.why, 80) }, { headers: timing() })
      }

      case 'reply': {
        if (!lines.length) return NextResponse.json({ error: 'Falta la conversación' }, { status: 400 })
        const said = [...lines].reverse().find((l) => l.who !== 'fran')?.text || ''
        const messages = liveMessages(mode, ctx, lines, replyTask(said))
        const enc = new TextEncoder()
        const stream = new ReadableStream<Uint8Array>({
          async start(controller) {
            try {
              for await (const piece of chatStream(cfg, messages, { maxTokens: 110, temperature: 0.5, signal })) {
                controller.enqueue(enc.encode(piece))
              }
            } catch (err) {
              if (!signal.aborted) console.warn('[live] reply stream failed:', err instanceof Error ? err.message : err)
            } finally {
              try { controller.close() } catch {}
            }
          },
        })
        return new Response(stream, {
          headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', ...timing() },
        })
      }

      case 'deep': {
        const covered = strList(body.covered, 30, 40)
        const raw = await chatComplete(
          cfg,
          liveMessages(mode, ctx, lines, deepTask({ covered, minutes: Math.max(0, Math.round(Number(body.minutes) || 0)) })),
          { json: true, maxTokens: 480, temperature: 0.3, signal },
        )
        const p = safeJsonParse<Record<string, unknown>>(raw) || {}
        const checks = (p.checks && typeof p.checks === 'object' ? p.checks : {}) as Record<string, unknown>
        const have = new Set<string>([
          ...covered,
          ...detectGates(transcript),
          // a checkpoint counts only with a quote that really is in the conversation; the "síes" never come from the model
          ...Object.entries(checks).filter(([k, v]) => !DETERMINISTIC_GATES.has(k) && quoteInTranscript(v, transcript)).map(([k]) => k),
        ])
        const sol = (p.solution && typeof p.solution === 'object' ? p.solution : {}) as Record<string, unknown>
        const alert = clip(p.alert, 200)
        return NextResponse.json({
          covered: mode.objectives.map((o) => o.id).filter((id) => have.has(id)),
          threeD: groundThreeD(normalizeThreeD(p.threeD), transcript),
          mirror: clientPhrases(strList(p.mirror, 10, 120), transcript, 6),
          solution: { id: clip(sol.id, 60), fit: Math.max(0, Math.min(100, Number(sol.fit) || 0)), why: clip(sol.why, 200) },
          alert: isEchoedInstruction(alert) ? '' : alert,
        }, { headers: timing() })
      }

      default:
        return NextResponse.json({ error: 'Acción desconocida' }, { status: 400 })
    }
  } catch (err) {
    if (signal.aborted) return new Response(null, { status: 499 })
    const msg = err instanceof Error ? err.message : 'Error del modelo'
    return NextResponse.json({ error: msg }, { status: 502 })
  }
}

/** "Listo para llamar": is everything a live call needs up and warm? */
export async function GET(req: NextRequest) {
  const cfg = resolveLLMConfig(req)
  const sttUrl = (process.env.STT_LOCAL_URL || '').replace(/\/+$/, '')
  const [llm, sttLocal] = await Promise.all([
    cfg.provider === 'ollama' ? ollamaStatus(cfg.model) : Promise.resolve(null),
    sttUrl
      ? fetch(`${sttUrl}/health`, { signal: AbortSignal.timeout(1500) }).then((r) => r.ok ? r.json() : null).catch(() => null)
      : Promise.resolve(null),
  ])
  const freeGB = Math.round((os.freemem() / 1e9) * 10) / 10
  // the local service answered: stop skipping it, so a freshly started `npm run stt` is used at once
  if (sttLocal) sttRevive('local')
  const chain = sttStatus()
  return NextResponse.json({
    provider: cfg.provider,
    model: cfg.model,
    llm,
    cloudKey: !!cfg.apiKey,
    stt: {
      local: sttLocal ? { ok: true, model: sttLocal.model, device: sttLocal.device } : sttUrl ? { ok: false } : null,
      deepgram: !!process.env.DEEPGRAM_API_KEY,
      chain: chain.providers,
    },
    ram: { freeGB, totalGB: Math.round((os.totalmem() / 1e9) * 10) / 10 },
  })
}
