'use client'

// The TwinShot side effects: fetch a lead's dossier into a client file, send a call's result back.
// Mapping rules live in lib/twinshot.ts (pure, tested).

import { loadSolutions } from '@/lib/solutions'
import {
  buildCallReport,
  dossierToClient,
  dossierToPrep,
  parseDossier,
  type TwinShotOutcome,
  type TwinShotReportStatus,
} from '@/lib/twinshot'
import { newClient, useClientStore } from '@/stores/clientStore'

/** Bring a lead in: upsert the client on twinshotId and pre-fill its prep. Returns the client id. */
export async function importLead(leadId: string, api: string): Promise<{ clientId: string } | { error: string }> {
  if (!/^\d+$/.test(leadId)) return { error: `El enlace de TwinShot no trae un lead válido («${leadId.slice(0, 20)}»).` }
  let raw: unknown
  try {
    const res = await fetch(`${api}/api/leads/${leadId}/dossier`, { signal: AbortSignal.timeout(8000) })
    if (!res.ok) return { error: `TwinShot respondió ${res.status} al pedir el lead #${leadId}.` }
    raw = await res.json()
  } catch {
    return { error: `No se pudo hablar con TwinShot en ${api}. ¿Está abierto?` }
  }
  const dossier = parseDossier(raw)
  if (!dossier) return { error: `TwinShot no devolvió un dossier válido para el lead #${leadId}.` }

  const store = useClientStore.getState()
  const existing = store.clients.find((c) => c.twinshotId === dossier.lead.id)
  const patch = dossierToClient(dossier, api, existing)
  let clientId: string
  if (existing) {
    store.update(existing.id, patch)
    clientId = existing.id
  } else {
    const c = newClient(patch)
    store.add(c)
    clientId = c.id
  }
  // a prep Liss already wrote (with questions) is kept; a dossier prep is refreshed
  const current = useClientStore.getState().clients.find((c) => c.id === clientId)
  if (!current?.prep || current.prep.source === 'twinshot') {
    const catalogIds = loadSolutions().filter((s) => s.active).map((s) => s.id)
    const prep = dossierToPrep(dossier, catalogIds)
    store.update(clientId, { prep, ...(prep.fitSolutionId && !current?.recommendedSolutionId ? { recommendedSolutionId: prep.fitSolutionId } : {}) })
  }
  return { clientId }
}

/**
 * Send a call's result to TwinShot, if the client came from there. Idempotent: TwinShot dedupes on
 * call_id, so resending the same call is safe. The status is kept on the client file.
 */
export async function reportCall(opts: {
  clientId: string | null | undefined
  callId: string
  recap: { type?: string; data?: Record<string, unknown> } | null
  conversation: string
  outcome?: TwinShotOutcome
  at?: Date
}): Promise<TwinShotReportStatus | null> {
  const client = opts.clientId ? useClientStore.getState().clients.find((c) => c.id === opts.clientId) : undefined
  const ts = client?.twinshot
  if (!client || !ts || !client.twinshotId) return null
  const body = buildCallReport({ recap: opts.recap, conversation: opts.conversation, callId: opts.callId, base: opts.at || new Date(), outcome: opts.outcome })
  let status: TwinShotReportStatus
  try {
    const res = await fetch(`${ts.api}/api/leads/${client.twinshotId}/call`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    })
    status = res.ok
      ? { callId: opts.callId, ok: true, at: new Date().toISOString(), outcome: body.outcome }
      : { callId: opts.callId, ok: false, at: new Date().toISOString(), outcome: body.outcome, error: `TwinShot respondió ${res.status}` }
  } catch {
    status = { callId: opts.callId, ok: false, at: new Date().toISOString(), outcome: body.outcome, error: `TwinShot no responde en ${ts.api}` }
  }
  const fresh = useClientStore.getState().clients.find((c) => c.id === client.id)
  if (fresh?.twinshot) useClientStore.getState().update(client.id, { twinshot: { ...fresh.twinshot, lastReport: status } })
  return status
}

/** Does this client report back to TwinShot? */
export function isTwinShotClient(clientId: string | null | undefined): boolean {
  return !!clientId && !!useClientStore.getState().clients.find((c) => c.id === clientId)?.twinshotId
}
