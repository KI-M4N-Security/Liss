'use client'

// Landing for TwinShot's "Llamar con Liss": fetch the lead's dossier, file it as a client,
// then open that client's prep. If TwinShot can't be reached, say so in one line and carry on.

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { RotateCcw } from 'lucide-react'
import { twinshotBase } from '@/lib/twinshot'
import { importLead } from '@/lib/twinshotSync'

export function TwinShotImport({ leadId, apiParam }: { leadId: string; apiParam: string | null }) {
  const router = useRouter()
  const api = twinshotBase(apiParam)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const ran = useRef(-1)

  useEffect(() => {
    if (ran.current === attempt) return
    ran.current = attempt
    void importLead(leadId, api).then((r) => {
      if ('clientId' in r) router.replace(`/dashboard/clients?id=${encodeURIComponent(r.clientId)}&from=twinshot`)
      else setError(r.error)
    })
  }, [leadId, api, attempt, router])

  return (
    <div className="max-w-xl mx-auto mt-16">
      <div className="glass-card rounded-2xl p-6 space-y-3">
        <p className="text-[10px] uppercase tracking-wider text-gold">Desde TwinShot · lead #{leadId}</p>
        {!error ? (
          <p className="text-sm text-muted-foreground flex items-center gap-2">
            <span className="w-3.5 h-3.5 border-2 border-gold/30 border-t-gold rounded-full animate-spin" />
            Trayendo el dossier del lead y preparando la llamada…
          </p>
        ) : (
          <>
            <p className="text-sm text-destructive">{error}</p>
            <div className="flex items-center gap-2">
              <button onClick={() => { setError(''); setAttempt((a) => a + 1) }}
                className="glass-card text-xs px-3 py-2 rounded-xl flex items-center gap-1.5">
                <RotateCcw className="w-3.5 h-3.5" /> Reintentar
              </button>
              <Link href="/dashboard/clients" className="text-xs text-gold hover:underline px-2">Seguir sin TwinShot</Link>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
