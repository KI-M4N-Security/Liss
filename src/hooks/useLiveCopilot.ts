'use client'

// The live copilot engine: three speeds, newest sentence always wins.
//
//   instant (0 ms)   method state from the conversation itself → phase, síes, move, alerts, 3D signals
//   fast    (~1 s)   reply to a client question/objection (streamed) + the next precise question
//   deep    (~10 s)  checkpoints with quotes, 3D evidence, mirroring, solution — only in pauses
//
// One local GPU serves everything, so the engine is the traffic controller: a new sentence cancels
// stale work, fast tasks never wait behind the deep pass, and the deep pass only runs when the
// conversation breathes. Results are published into the call store as one CoachState, so every
// existing panel (phase rail, 3D, mirror, solution…) keeps working unchanged.

import { useCallback, useEffect, useRef, useState } from 'react'
import { useCallStore } from '@/stores/callStore'
import type { MeetingMode } from '@/lib/modes'
import type { CallQuestion } from '@/types'
import { isClientQuestion, isObjection, mergeThreeD, methodState, ungroundedFigures, type LiveLine } from '@/lib/liveMethod'
import { questionSentences, type ThreeD } from '@/lib/salesMethod'

export interface LivePulse {
  /** when the last sentence arrived */
  lastLineAt: number
  /** when Liss last caught up with it */
  lastAnswerAt: number
  /** what the model is doing right now */
  busy: 'reply' | 'next' | 'deep' | null
  /** how long the last fast suggestion took (ms) */
  lastMs: number | null
  /** local model warm-up: idle → warming → ready | error */
  warm: 'idle' | 'warming' | 'ready' | 'error'
  warmMs: number | null
}

interface DeepResult {
  covered: string[]
  threeD: ThreeD
  mirror: string[]
  solution: { id: string; fit: number; why: string }
  alert: string
}

interface Options {
  mode: MeetingMode
  /** a sales call is running (live or typed) */
  enabled: boolean
  /** the client has their own channel (tab audio / typed with a speaker); otherwise one mic hears everyone */
  speakersKnown: boolean
  getHeaders: () => Promise<Record<string, string>>
  getCtx: () => { solutions: string; client: string }
  franTalkPct: () => number | null
  startedAt: number | null
  onReplyDone?: (q: CallQuestion) => void
}

const DEEP_PAUSE_MS = 2500
const DEEP_MIN_GAP_MS = 20000

function toLines(speakersKnown: boolean): LiveLine[] {
  return useCallStore.getState().conversationTimeline.map((e) => ({
    who: e.speaker === 'investor' ? 'cliente' : speakersKnown ? 'fran' : 'desconocido',
    text: e.text,
  }))
}

export function useLiveCopilot(opts: Options) {
  const optsRef = useRef(opts)
  // latest options for the engine's callbacks (declared first, so it runs before the effects below)
  useEffect(() => {
    optsRef.current = opts
  })
  const [pulse, setPulse] = useState<LivePulse>({ lastLineAt: 0, lastAnswerAt: 0, busy: null, lastMs: null, warm: 'idle', warmMs: null })
  const [nextLoading, setNextLoading] = useState(false)
  const [replyId, setReplyId] = useState<string | null>(null)

  const nextQ = useRef<{ q: string; why: string; target: string } | null>(null)
  const deep = useRef<DeepResult | null>(null)
  const lastDeepAt = useRef(0)
  const linesAtDeep = useRef(0)
  const ctl = useRef<{ reply?: AbortController; next?: AbortController; deep?: AbortController; warm?: AbortController }>({})
  const fastChain = useRef<Promise<void>>(Promise.resolve())
  const deepTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const seen = useRef(0)

  const post = useCallback(async (action: string, extra: Record<string, unknown>, signal: AbortSignal) => {
    const o = optsRef.current
    return fetch('/api/live', {
      method: 'POST',
      headers: await o.getHeaders(),
      body: JSON.stringify({ action, mode: o.mode.id, ctx: o.getCtx(), ...extra }),
      signal,
    })
  }, [])

  /** Merge the three speeds into the CoachState every panel already reads. */
  const publish = useCallback(() => {
    const o = optsRef.current
    const st = useCallStore.getState()
    const lines = toLines(o.speakersKnown)
    const talk = o.franTalkPct()
    const m = methodState(o.mode, lines, [...st.coveredObjectives, ...(deep.current?.covered || [])], talk)
    if (m.covered.length !== st.coveredObjectives.length) st.setCoveredObjectives(m.covered)
    const d = deep.current
    st.setCoach({
      phase: m.phase,
      threeD: mergeThreeD(m.threeD, d?.threeD),
      questions: nextQ.current && m.next ? [nextQ.current] : [],
      reinforce: [],
      mirror: d?.mirror || [],
      solution: d?.solution || { id: '', fit: 0, why: '' },
      alert: m.alert || d?.alert || '',
      move: m.move,
      franTalk: talk,
      updatedAt: Date.now(),
    })
    return m
  }, [])

  // ---- fast: reply to the client (streamed into its card) --------------------------------------
  const runReply = useCallback(async (lines: LiveLine[], said: string, objection: boolean) => {
    ctl.current.reply?.abort()
    const ac = new AbortController()
    ctl.current.reply = ac
    const st = useCallStore.getState()
    const id = crypto.randomUUID()
    const card: CallQuestion = {
      id,
      call_id: st.callId || '',
      question_text: objection ? said : questionSentences(said),
      itemType: objection ? 'objection' : 'question',
      category: objection ? 'objecion' : 'otro',
      detected_at: new Date().toISOString(),
      suggested_answer: '',
      strongAnswer: '',
      followUpQuestion: '',
      redFlags: [],
      evidence: [],
      risk_level: 'low',
    }
    st.addQuestion(card)
    setReplyId(id)
    const t0 = performance.now()
    setPulse((p) => ({ ...p, busy: 'reply' }))

    // a prepared answer from Fran's bank, in parallel (keyword match, no model)
    void (async () => {
      try {
        const res = await fetch('/api/answers/match', {
          method: 'POST',
          headers: await optsRef.current.getHeaders(),
          body: JSON.stringify({ question_text: card.question_text }),
          signal: ac.signal,
        })
        const data = res.ok ? await res.json() : null
        if (data?.match) {
          useCallStore.getState().updateQuestion(id, {
            strongAnswer: data.match.strong_answer || data.match.short_answer || '',
            followUpQuestion: data.match.follow_up_question || '',
          })
        }
      } catch {}
    })()

    let text = ''
    try {
      const res = await post('reply', { lines }, ac.signal)
      if (!res.ok || !res.body) throw new Error(String(res.status))
      const reader = res.body.getReader()
      const dec = new TextDecoder()
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        text += dec.decode(value, { stream: true })
        useCallStore.getState().updateQuestion(id, { suggested_answer: text.trimStart() })
      }
      text = text.trim().replace(/^["«]|["»]$/g, '')
      if (!text || /^[-–—.]+$/.test(text)) {
        // the model judged it was Fran speaking (shared mic): no card
        useCallStore.getState().removeQuestion(id)
        setReplyId((cur) => (cur === id ? null : cur))
      } else {
        // figures the model can't back with the catalog, the client file or the conversation
        const sources = JSON.stringify(optsRef.current.getCtx()) + ' ' + lines.map((l) => l.text).join(' ')
        const unsure = ungroundedFigures(text, sources)
        const redFlags = unsure.length
          ? [`Comprueba antes de decirlo: ${unsure.map((f) => `«${f}»`).join(', ')} no está en tu catálogo ni en la ficha.`]
          : []
        useCallStore.getState().updateQuestion(id, { suggested_answer: text, redFlags })
        optsRef.current.onReplyDone?.({ ...card, suggested_answer: text, redFlags })
        const ms = Math.round(performance.now() - t0)
        setPulse((p) => ({ ...p, lastAnswerAt: Date.now(), lastMs: ms }))
      }
    } catch {
      if (!ac.signal.aborted && !text) useCallStore.getState().removeQuestion(id)
    } finally {
      setPulse((p) => ({ ...p, busy: p.busy === 'reply' ? null : p.busy }))
    }
  }, [post])

  // ---- fast: the next precise question / "sí" sentence -----------------------------------------
  const runNext = useCallback(async (lines: LiveLine[], stepId: string) => {
    ctl.current.next?.abort()
    const ac = new AbortController()
    ctl.current.next = ac
    setNextLoading(true)
    setPulse((p) => ({ ...p, busy: 'next' }))
    const t0 = performance.now()
    try {
      const res = await post('next_q', { lines, step: stepId }, ac.signal)
      if (!res.ok) return
      const data = await res.json()
      if (ac.signal.aborted) return
      nextQ.current = data.q ? { q: data.q, why: data.why || '', target: stepId } : nextQ.current
      publish()
      setPulse((p) => ({ ...p, lastAnswerAt: Date.now(), lastMs: Math.round(performance.now() - t0) }))
    } catch {
      // aborted by a newer sentence, or the model is down: the instant layer still guides
    } finally {
      if (ctl.current.next === ac) setNextLoading(false)
      setPulse((p) => ({ ...p, busy: p.busy === 'next' ? null : p.busy }))
    }
  }, [post, publish])

  // ---- deep: only when the conversation breathes -----------------------------------------------
  const runDeep = useCallback(async () => {
    const o = optsRef.current
    await fastChain.current
    const lines = toLines(o.speakersKnown)
    if (!lines.length || lines.length === linesAtDeep.current) return
    ctl.current.deep?.abort()
    const ac = new AbortController()
    ctl.current.deep = ac
    setPulse((p) => ({ ...p, busy: p.busy || 'deep' }))
    try {
      const res = await post('deep', {
        lines,
        covered: useCallStore.getState().coveredObjectives,
        minutes: o.startedAt ? Math.floor((Date.now() - o.startedAt) / 60000) : 0,
      }, ac.signal)
      if (!res.ok) return
      const data = (await res.json()) as DeepResult
      if (ac.signal.aborted) return
      deep.current = data
      lastDeepAt.current = Date.now()
      linesAtDeep.current = lines.length
      publish()
    } catch {
      // superseded by new speech: it runs again at the next pause
    } finally {
      setPulse((p) => ({ ...p, busy: p.busy === 'deep' ? null : p.busy }))
    }
  }, [post, publish])

  const scheduleDeep = useCallback(() => {
    if (deepTimer.current) clearTimeout(deepTimer.current)
    deepTimer.current = setTimeout(() => {
      const fresh = toLines(optsRef.current.speakersKnown).length - linesAtDeep.current
      if (fresh >= 3 || (fresh > 0 && Date.now() - lastDeepAt.current > DEEP_MIN_GAP_MS)) void runDeep()
    }, DEEP_PAUSE_MS)
  }, [runDeep])

  // ---- every new sentence ----------------------------------------------------------------------
  const timelineLength = useCallStore((s) => s.conversationTimeline.length)
  useEffect(() => {
    const o = optsRef.current
    if (!o.enabled) return
    if (timelineLength <= seen.current) {
      seen.current = timelineLength
      return
    }
    seen.current = timelineLength
    const lines = toLines(o.speakersKnown)
    const last = lines[lines.length - 1]
    if (!last) return
    const now = Date.now()
    setPulse((p) => ({ ...p, lastLineAt: now }))

    // instant layer: phase, síes, move, alerts — before anything else
    const m = publish()
    ctl.current.deep?.abort()

    if (last.who === 'fran') {
      // Fran's own line: the instant layer already caught up
      setPulse((p) => ({ ...p, lastAnswerAt: now }))
    } else {
      const late = o.mode.id === 'cierre' || !m.next || m.next.phase === 'f4'
      const objection = isObjection(last.text, late)
      const wantsReply = isClientQuestion(last.text) || objection
      const step = m.next?.id
      ctl.current.next?.abort()
      // one GPU: run the fast tasks in order (reply first), never behind the deep pass
      fastChain.current = fastChain.current.then(async () => {
        if (wantsReply) await runReply(lines, last.text, objection)
        // a newer sentence already arrived → its own turn will ask for the next question
        if (step && toLines(optsRef.current.speakersKnown).length === lines.length) await runNext(lines, step)
        else if (!step) {
          nextQ.current = null
          publish()
          setPulse((p) => ({ ...p, lastAnswerAt: Date.now() }))
        }
      })
    }
    scheduleDeep()
  }, [timelineLength, publish, runReply, runNext, scheduleDeep])

  /** Read the call's fixed prompt once (method + catalog + client), so the first suggestion is instant. */
  const warm = useCallback(async () => {
    ctl.current.warm?.abort()
    const ac = new AbortController()
    ctl.current.warm = ac
    setPulse((p) => ({ ...p, warm: 'warming' }))
    try {
      const res = await post('warm', { lines: toLines(optsRef.current.speakersKnown) }, ac.signal)
      const data = await res.json().catch(() => ({}))
      if (ac.signal.aborted) return
      setPulse((p) => ({ ...p, warm: res.ok ? 'ready' : 'error', warmMs: data.ms ?? null }))
    } catch {
      if (!ac.signal.aborted) setPulse((p) => ({ ...p, warm: 'error' }))
    }
  }, [post])

  /** New call: forget the previous one's suggestions and stop anything in flight. */
  const reset = useCallback(() => {
    Object.values(ctl.current).forEach((c) => c?.abort())
    ctl.current = {}
    if (deepTimer.current) clearTimeout(deepTimer.current)
    nextQ.current = null
    deep.current = null
    lastDeepAt.current = 0
    linesAtDeep.current = 0
    seen.current = 0
    fastChain.current = Promise.resolve()
    setReplyId(null)
    setNextLoading(false)
    setPulse((p) => ({ ...p, lastLineAt: 0, lastAnswerAt: 0, busy: null, lastMs: null }))
  }, [])

  useEffect(() => () => {
    Object.values(ctl.current).forEach((c) => c?.abort())
    if (deepTimer.current) clearTimeout(deepTimer.current)
  }, [])

  return { pulse, nextLoading, replyId, warm, reset }
}
