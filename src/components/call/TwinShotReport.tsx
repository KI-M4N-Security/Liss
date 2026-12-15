'use client'

// After a call with a TwinShot lead: did the result go back? If the call had nothing to recap
// (no answer, voicemail), one click says how it went.

import { useState } from 'react'
import { Check, RotateCcw, Send, TriangleAlert } from 'lucide-react'
import { OUTCOME_LABEL, type TwinShotOutcome, type TwinShotReportStatus } from '@/lib/twinshot'
import { reportCall } from '@/lib/twinshotSync'
import { authHeaders } from '@/lib/callMemory'
import { useAuth } from '@/components/providers'
import { useCallStore } from '@/stores/callStore'
import { useClientStore } from '@/stores/clientStore'

const QUICK: TwinShotOutcome[] = ['no_answer', 'callback', 'not_now', 'no']

export function TwinShotStatusLine({ status }: { status: TwinShotReportStatus }) {
  return status.ok ? (
    <span className="text-xs text-green-400 flex items-center gap-1.5">
      <Check className="w-3.5 h-3.5" /> Enviado a TwinShot{status.outcome ? ` · ${OUTCOME_LABEL[status.outcome]}` : ''}
    </span>
  ) : (
    <span className="text-xs text-destructive flex items-center gap-1.5">
      <TriangleAlert className="w-3.5 h-3.5" /> No llegó a TwinShot: {status.error}
    </span>
  )
}

/**
 * In the after-call view. Reads the recap state from the call store: while the recap is being
 * written it waits; once filed it shows whether TwinShot got it; with no recap it offers the
 * quick outcomes.
 */
export function TwinShotReport({ clientId, callId, conversation }: { clientId: string | null | undefined; callId: string | null | undefined; conversation: string }) {
  const recap = useCallStore((s) => s.recap)
  const effectiveClientId = recap.clientId || clientId
  const client = useClientStore((s) => (effectiveClientId ? s.clients.find((c) => c.id === effectiveClientId) : undefined))
  const [sending, setSending] = useState(false)
  const [status, setStatus] = useState<TwinShotReportStatus | null>(null)
  const userId = useAuth().user?.id
  if (!client?.twinshotId) return null

  const shown = status || recap.twinshot || null
  const id = callId || `liss-${client.id}-${new Date().toISOString().slice(0, 16)}`

  async function send(outcome?: TwinShotOutcome) {
    setSending(true)
    const r = await reportCall({
      clientId: client!.id,
      callId: id,
      recap: recap.status === 'done' ? { type: recap.type, data: recap.data } : null,
      conversation,
      outcome,
    })
    setStatus(r)
    // keep it with the meeting in Historial (the recap row is replaced whole, so carry it along)
    if (r && callId) {
      const filed = recap.status === 'done' ? { type: recap.type, data: recap.data, clientId: recap.clientId } : { clientId: client!.id }
      void authHeaders(userId).then((headers) =>
        fetch(`/api/calls/${callId}`, { method: 'PATCH', headers, body: JSON.stringify({ recap: { ...filed, twinshot: r } }) }).catch(() => {}),
      )
    }
    setSending(false)
  }

  return (
    <div className="glass-card rounded-xl px-4 py-3 flex flex-wrap items-center gap-x-3 gap-y-2 border-gold/15">
      <span className="text-[10px] uppercase tracking-wider text-muted-foreground">TwinShot · lead #{client.twinshotId}</span>
      {recap.status === 'running' && !shown && <span className="text-xs text-muted-foreground">Se enviará cuando Liss termine el resultado…</span>}
      {shown && <TwinShotStatusLine status={shown} />}
      {shown && !shown.ok && (
        <button onClick={() => send()} disabled={sending} className="text-xs text-gold hover:underline flex items-center gap-1 disabled:opacity-50">
          <RotateCcw className="w-3 h-3" /> Reintentar
        </button>
      )}
      {!shown && recap.status !== 'running' && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-muted-foreground mr-1">¿Cómo fue?</span>
          {recap.status === 'done' && (
            <button onClick={() => send()} disabled={sending} className="text-xs px-2.5 py-1 rounded-lg border border-gold/40 text-gold flex items-center gap-1 disabled:opacity-50">
              <Send className="w-3 h-3" /> Enviar resultado
            </button>
          )}
          {QUICK.map((o) => (
            <button key={o} onClick={() => send(o)} disabled={sending}
              className="text-xs px-2.5 py-1 rounded-lg border border-border hover:border-gold/40 hover:text-gold transition disabled:opacity-50">
              {OUTCOME_LABEL[o]}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
