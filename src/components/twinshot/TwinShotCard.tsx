'use client'

// What TwinShot found before the call — research, not the client's words.

import { ExternalLink } from 'lucide-react'
import { offerPlan, SEGMENT_LABEL, type TwinShotLink } from '@/lib/twinshot'
import { loadSolutions } from '@/lib/solutions'
import { useState } from 'react'
import { TwinShotStatusLine } from '@/components/call/TwinShotReport'

export function TwinShotCard({ t }: { t: TwinShotLink }) {
  const [catalog] = useState(() => loadSolutions())
  const plan = offerPlan(t.offer, t.segment, catalog)
  const badges = [t.tier && `Tier ${t.tier}`, t.shot !== null && `Shot ${t.shot}`, t.channel && `Canal: ${t.channel}`, SEGMENT_LABEL[t.segment] && `Web: ${SEGMENT_LABEL[t.segment]}`].filter(Boolean) as string[]
  return (
    <div className="glass-card rounded-2xl p-5 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {t.twinshotUrl ? (
          <a href={t.twinshotUrl} target="_blank" rel="noreferrer"
            className="text-[11px] px-2 py-0.5 rounded-full border border-gold/40 text-gold flex items-center gap-1 hover:bg-gold/5">
            Desde TwinShot · lead #{t.id} <ExternalLink className="w-3 h-3" />
          </a>
        ) : (
          <span className="text-[11px] px-2 py-0.5 rounded-full border border-gold/40 text-gold">Desde TwinShot · lead #{t.id}</span>
        )}
        {badges.map((b) => <span key={b} className="text-[11px] px-2 py-0.5 rounded-full bg-white/5 text-muted-foreground">{b}</span>)}
        {t.lastReport && <span className="ml-auto"><TwinShotStatusLine status={t.lastReport} /></span>}
      </div>
      {t.hook && (
        <div>
          <p className="text-[10px] text-gold uppercase tracking-wider mb-0.5">Gancho para abrir</p>
          <p className="text-sm">{t.hook}</p>
        </div>
      )}
      <div className="grid sm:grid-cols-2 gap-x-6 gap-y-2">
        {t.gaps.length > 0 && (
          <div>
            <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Huecos que vio TwinShot</p>
            {t.gaps.slice(0, 4).map((g, i) => <p key={i} className="text-xs text-muted-foreground">• {g}</p>)}
          </div>
        )}
        {plan.steps.length > 0 && (
          <div>
            <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Qué proponer</p>
            {plan.steps.map((x, i) => (
              <p key={i} className="text-xs">
                <span className="text-gold">{i + 1} · {x.label}:</span> {x.name}
                {x.price && <span className="text-muted-foreground"> · {x.price}</span>}
              </p>
            ))}
            {plan.note && <p className="text-xs text-muted-foreground mt-0.5">{plan.note}</p>}
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3 text-xs">
        {t.preview && (
          <a href={t.preview.url} target="_blank" rel="noreferrer" className="text-gold hover:underline flex items-center gap-1">
            Su preview{t.preview.live ? '' : ' (sin publicar)'} <ExternalLink className="w-3 h-3" />
          </a>
        )}
        {t.phone && <a href={`tel:${t.phone.replace(/\s+/g, '')}`} className="text-muted-foreground hover:text-foreground">{t.phone}</a>}
        {t.email && <span className="text-muted-foreground">{t.email}</span>}
        <span className="text-muted-foreground/50 ml-auto">Estimaciones de TwinShot, no palabras del cliente.</span>
      </div>
    </div>
  )
}
