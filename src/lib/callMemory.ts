'use client'

// After-call memory: the moment a call ends, Liss writes its result and files it where the next
// steps will read it — no button to remember to press.
//
//   call ends → recap (3D verdict / brief / close outcome) → client dossier (3D, their words,
//   objections, who decides, next step, what Fran promised) + the call row in Historial.
//
// The dossier is what the prep, the live copilot (it's in the fixed prompt prefix) and the
// proposal document read, so every call makes the next one sharper.

import { supabase } from '@/lib/supabase'
import { llmHeaders, salesContextPayload } from '@/lib/llmClient'
import { getMode } from '@/lib/modes'
import { normalizeThreeD, type ThreeD } from '@/lib/salesMethod'
import { useCallStore } from '@/stores/callStore'
import { newClient, useClientStore, type MeetingFacts } from '@/stores/clientStore'
import { reportCall } from '@/lib/twinshotSync'
import type { TwinShotReportStatus } from '@/lib/twinshot'

export async function authHeaders(userId?: string | null): Promise<Record<string, string>> {
  const extra: Record<string, string> = { 'x-user-id': userId || '' }
  const session = await supabase.auth.getSession()
  const token = session.data.session?.access_token
  if (token) extra.Authorization = `Bearer ${token}`
  return llmHeaders(extra)
}

function strs(v: unknown, max = 6): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !!x.trim()).slice(0, max) : []
}

function str(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() ? v.trim() : undefined
}

/** Short line for the call row in Historial. */
export function recapSummary(type: string, data: Record<string, unknown>): string | undefined {
  if (typeof data.summary === 'string' && data.summary.trim()) return data.summary
  if (type === 'threed') return [data.verdict, data.situationA].filter((x) => typeof x === 'string' && x).join(' · ') || undefined
  return undefined
}

/**
 * File a recap in the client's dossier (creating one from the meeting if there was none).
 * Returns the dossier id.
 */
export function saveRecapToClient(
  clientId: string | null | undefined,
  clientName: string,
  modeLabel: string,
  json: { type?: string; data?: Record<string, unknown> },
  callId?: string | null,
): string {
  const store = useClientStore.getState()
  let id = clientId || ''
  if (!id || !store.clients.some((c) => c.id === id)) {
    const c = newClient({ name: clientName || 'Cliente', stage: 'cualificacion' })
    store.add(c)
    id = c.id
  }
  const d = json.data || {}
  const vocab = strs(d.vocabulary, 16)
  if (vocab.length) store.addVocabulary(id, vocab)
  const date = new Date().toISOString()
  const base: MeetingFacts = { date, mode: modeLabel, callId: callId || undefined, objections: [], promised: [] }

  if (json.type === 'threed') {
    const sol = (d.solution && typeof d.solution === 'object' ? d.solution : {}) as { id?: string }
    const facts: MeetingFacts = {
      ...base,
      verdict: str(d.verdict),
      situationA: str(d.situationA),
      situationB: str(d.situationB),
      objections: strs(d.objections),
      decisores: str(d.decisores),
      nextStep: str(d.nextStep),
      followUp: str(d.followUpMessage),
    }
    store.update(id, {
      threeD: normalizeThreeD(d.threeD as ThreeD | undefined),
      lastMeeting: facts,
      ...(sol.id ? { recommendedSolutionId: sol.id } : {}),
      ...(d.verdict === 'DESCARTAR' ? { stage: 'perdido' as const } : {}),
    })
    store.addHistory(id, {
      date,
      mode: modeLabel,
      verdict: facts.verdict,
      summary: [facts.situationA && `Hoy: ${facts.situationA}`, facts.situationB && `Quiere: ${facts.situationB}`, facts.nextStep && `Siguiente: ${facts.nextStep}`]
        .filter(Boolean)
        .join(' · '),
    })
  } else if (json.type === 'proposal') {
    const prev = store.clients.find((c) => c.id === id)?.lastMeeting
    const facts: MeetingFacts = {
      ...base,
      verdict: str(d.outcome),
      // a close call doesn't restate A/B: keep what qualification found
      situationA: prev?.situationA,
      situationB: prev?.situationB,
      decisores: prev?.decisores,
      objections: strs(d.openObjections),
      promised: strs(d.promised),
      nextStep: str(d.nextStep),
      followUp: str(d.followUpMessage),
    }
    store.update(id, { lastMeeting: facts, ...(d.outcome === 'cerrado' ? { stage: 'cliente' as const } : {}) })
    store.addHistory(id, { date, mode: modeLabel, verdict: facts.verdict, summary: String(d.summary || '') })
  } else if (json.type === 'brief') {
    store.addHistory(id, { date, mode: modeLabel, summary: String(d.summary || '') })
  }
  return id
}

/** Enough conversation to be worth a recap (an empty or two-line test call isn't). */
export function worthRecapping(conversation: string): boolean {
  const clientLines = conversation.split('\n').filter((l) => /^cliente:/i.test(l.trim())).length
  return conversation.trim().length >= 200 && (clientLines >= 2 || !/^(fran|cliente):/im.test(conversation))
}

export interface FiledRecap {
  type: string
  data: Record<string, unknown>
  clientId: string
  /** sent back to TwinShot (only for clients that came from there) */
  twinshot?: TwinShotReportStatus | null
}

/**
 * Write a meeting's result from its conversation and file it (dossier + call row).
 * Used when a call ends and from Historial for older calls that never got one.
 */
export async function recapAndFile(opts: {
  userId?: string | null
  callId?: string | null
  modeId: string
  conversation: string
  clientId?: string | null
  clientName: string
}): Promise<FiledRecap> {
  const mode = getMode(opts.modeId)
  const headers = await authHeaders(opts.userId)
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers,
    body: JSON.stringify({ action: 'recap', mode: mode.id, transcript: opts.conversation, ctx: salesContextPayload(opts.clientId) }),
  })
  const json = await res.json()
  if (!res.ok) throw new Error(json.error || 'recap failed')
  const type = String(json.type || mode.recapType)
  const data = (json.data || {}) as Record<string, unknown>
  const clientId = saveRecapToClient(opts.clientId, opts.clientName, mode.label, { type, data }, opts.callId)
  // a lead from TwinShot gets its result back; one call = one call_id, so a resend is deduped there
  const twinshot = await reportCall({
    clientId,
    callId: opts.callId || `liss-${clientId}-${Date.now()}`,
    recap: { type, data },
    conversation: opts.conversation,
  })
  if (opts.callId) {
    await fetch(`/api/calls/${opts.callId}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({
        recap: { type, data, clientId, mode: mode.id, ...(twinshot ? { twinshot } : {}) },
        summary: recapSummary(type, data),
      }),
    }).catch(() => {})
  }
  return { type, data, clientId, twinshot }
}

/** The dossier a past meeting belongs to, by name (calls don't store the client id until they're recapped). */
export function clientIdByName(name: string | null | undefined): string | null {
  const key = (name || '').trim().toLowerCase()
  if (!key) return null
  return useClientStore.getState().clients.find((c) => c.name.trim().toLowerCase() === key)?.id || null
}

/**
 * Write the after-call result and file it. Safe to fire and forget: progress lives in the call
 * store (recap.status), so the panel shows it whether or not it is open, and a second call while
 * one is running is ignored.
 */
export async function runCallRecap(opts: Parameters<typeof recapAndFile>[0]): Promise<void> {
  const st = useCallStore.getState()
  if (st.recap.status === 'running') return
  st.setRecap({ status: 'running' })
  try {
    const r = await recapAndFile(opts)
    // a newer call may have started meanwhile: only show it if this is still the same meeting
    if (useCallStore.getState().recap.status === 'running') useCallStore.getState().setRecap({ status: 'done', ...r })
  } catch {
    if (useCallStore.getState().recap.status === 'running') useCallStore.getState().setRecap({ status: 'error' })
  }
}
