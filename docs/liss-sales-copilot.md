# Liss — Sales Copilot (fundamentals & design)

> Branch: `feat/liss-sales-copilot`. Overnight build by Cypher (K1) on Fran's brief:
> turn Liss into the sharpest possible live copilot that **raises our close rate** on the
> web-redesign / Paradax pipeline. This doc is the "what are we actually trying to achieve".

## 1. North star

**Liss listens to our sales meetings in real time and drives each one to its goal,
so we close more deals and leave every meeting with the exact artifact that advances it.**

Liss is NOT a lead-finder, not a preview generator, not a landing page. It is the thing in
our pocket during the pitch. Its only job: **make Fran close better, live, in the room.**

Pipeline reminder: find prospect → generate striking live preview → **meet & pitch (here is where Liss lives)** → close €450 setup + €49/mo retainer (restaurants) / Paradax SaaS (agencies).

## 2. Why close rate leaks (the problem Liss attacks)

Deals in this pipeline die from three repeatable, preventable mistakes:

1. **Skipped steps** — we never confirmed the decision-maker, never actually asked for the
   close, never booked the next step. The meeting "went well" and goes nowhere.
2. **Fumbled objections** — "es caro", "ya tengo Instagram", "¿y quién lo mantiene?", "me lo pienso".
   A beat of hesitation loses authority.
3. **Lost thread in discovery** — we leave a brief meeting missing the domain owner, the photos,
   the real must-haves — so the build stalls and momentum dies.

Liss's three core features map 1:1 onto these:

| Leak | Liss feature |
|---|---|
| Skipped steps | **Objective Tracker** — live checklist of this meeting's goal, auto-ticked |
| Fumbled objections | **Objection radar + instant rebuttal** (Spanish, grounded in our offer) |
| Lost thread | **Next-Best-Move** nudge + (in Brief mode) structured intake that fills itself |

That's the whole thesis. Everything else is support.

## 3. Meeting modes (the core new concept)

A meeting has a *type*, and the type defines the goal, the checklist, the objections to expect,
and the artifact we must walk away with. Three modes (+ legacy investor kept, hidden by default):

### VALIDAR — Qualify (~10 min)
- **Goal:** decide GO / NO-GO / NURTURE before we invest effort in a full preview+pitch.
- **Objective checklist:** decision-maker confirmed · real pain with current web presence ·
  budget fits (≥ €450 + €49/mo) · timeline · who maintains it today · competitor/alternative.
- **Walk-away artifact:** **Qualification scorecard** (verdict + reasons + recommended next step).

### BRIEF — Discovery (~20 min)
- **Goal:** extract everything needed to build the real site/preview.
- **Live intake fields (fill from conversation):** business basics · current site/social · target
  customer · services/menu/listings · brand vibe & references · must-have content · photos/assets ·
  domain & email ownership · competitors they admire · definition of success.
- **Walk-away artifact:** **Creative brief** (ready for the build step) + recap message.

### CIERRE — Pitch & Close
- **Goal:** reveal the preview, tie it to their pain, present price, handle objections, **ask for the close**, book next step.
- **Objective checklist:** preview shown · value tied to their pain · price presented ·
  objection(s) handled · close attempted · next step booked.
- **Walk-away artifact:** **Proposal recap + follow-up message** (WhatsApp/phone-friendly,
  LSSI-safe — no cold spam copy) + CRM status.

## 4. Cross-cutting fundamentals

- **Spanish-first.** The meetings happen in Castilian with Denia/Marina Alta business owners.
  UI + every prompt default to Spanish; English toggle available.
- **Objection-aware, not just question-aware.** Detection must fire on statements of doubt/resistance
  and on buying signals, not only on "?"/question words.
- **Business Profile (persistent).** Our offer is constant: €450 setup + €49/mo, what's included,
  positioning, tone (neutral-human, no urgency/superlatives/emojis, one CTA, real facts only).
  Stored once in Settings and injected into every prompt so answers are specific even with zero uploads.
- **Prospect/Deal context per meeting.** Business name, type, the live-preview URL, notes — loaded before start.
- **In-person first.** Founder mic (Deepgram) is primary; tab-capture is secondary/optional and hidden
  unless it's a remote call. A phone catching Fran's side is the realistic setup.
- **Elegance = speed + calm.** One glance tells Fran: what's left to achieve, the one next move,
  and the rebuttal if hit. No clutter. Gold/glass premium theme kept.

## 5. Architecture (additive, non-breaking)

- `src/lib/modes.ts` — mode registry (config only). Single source of truth for labels, checklist,
  objection seeds, intake fields, persona, categories, recap type.
- `src/lib/businessProfile.ts` + Settings UI — the persistent offer/positioning profile.
- `src/lib/prompts.ts` — rewritten mode/persona-aware, Spanish-first builders:
  detect (question|objection|signal), answer (rebuttal framing), coverage (checklist ticking),
  next_move, and mode-specific recap (scorecard|brief|proposal).
- `src/app/api/chat/route.ts` — new actions `coverage`, `next_move`, `recap`; existing actions kept.
  `mode` + `context` threaded through.
- `src/stores/callStore.ts` — add `mode`, prospect/business fields, `objectives`, `nextMove`
  (investor fields kept for back-compat).
- Call page — mode selector + prospect loader before start; objective tracker + next-move panel; relabelled.
- `AfterCallPanel` — mode-aware recap tab.
- `supabase/schema.sql` — additive nullable columns on `calls` (`meeting_type`, `business_name`,
  `business_type`, `preview_url`, `intake` JSONB, `objectives` JSONB). Idempotent `ADD COLUMN IF NOT EXISTS`.
  Nothing dropped; `call_questions` reused (a detected item can be a question OR objection).

## 6. Explicitly out of scope tonight
Deploy (needs Fran's yes), pushing/PR, lead discovery, preview generation, mobile PWA packaging,
real multi-language beyond ES/EN, touching the live Supabase data. Build stays on branch, local commits only.

## 7. Assumptions (made because Fran is away — correct me in the morning)
- Primary language of meetings = Spanish. (English kept as toggle.)
- Offer = €450 setup + €49/mo for restaurants; Paradax SaaS priced per-agency (left configurable in Business Profile).
- In-person/phone is the dominant modality; remote/tab-audio is the exception.
- Keeping the investor mode around costs nothing and may be reused, so it stays (hidden).

## 8. v2 "superpowers" — the method becomes the engine

Source: Fran's own sales-call method (4 phases) + the 3D rule. Encoded once in `src/lib/salesMethod.ts`;
prompts, live UI and recap all read from it.

**Two calls, two jobs.**
| | Cualificación | Propuesta |
|---|---|---|
| Phases | F1 Conexión + marco → F2 Contexto + dolor → F3 Pintar el mañana → cierre hacia propuesta | F4 Presentar la solución |
| Fran talks | ~10-20% (only to ask) | ~70-90% (authority) |
| Liss shows | the next precise question, 3D filling with literal quotes, "síes" chain, talk meter | lines to say in *their* words, price-then-silence, "¿es el dinero o algo más?" |
| Ends with | budget asked/range confirmed + proposal meeting with all decision makers | yes + clear next steps (invoice, contract, payment, start) |

**The 3D rule.** Dolor, Dinero, Deseo, each 0-3 (sin datos / indicio / claro / confirmado con sus palabras o una
cifra), each with the client's literal evidence and what is still missing. All three ≥ 2 → verdict PROPUESTA.
The rule decides the verdict server-side, not the model's mood.

**One coach tick.** Every ~20 s (and after each detection or typed note) one structured LLM call returns phase,
checkpoints, 3D, up to 3 questions, reinforce points, mirror terms, solution match, an alert when Fran breaks the
method, the next move and a talk estimate. One call instead of several keeps it viable on a local 4B model.

**Mirroring.** Every tick harvests the client's literal expressions; they accumulate in the call and in the client
dossier, are emphasized in F4 / the proposal call, and the follow-up message is written with them.

**Know the client before the call.** Calendly booking questions categorize each client (sector, stack, size, pain,
decisor, urgency, volume). The dossier + catalog → "Preparar": opener with the frame, 7 striking questions in method
order, 3D hypothesis, likely solution, what to reinforce, what never to say, the one proof to show.

**Know every solution.** The catalog (web local; Paradax Essential / Pro fundador / Bespoke; editable) carries pains,
outcomes, real proof, when not to offer, what not to say and the usual gateway step, so Liss matches by pain and desire,
not by product.

**Local model.** Ollama/Nemotron behind an env-only base URL, thinking disabled, JSON mode, automatic OpenRouter fallback.
Hardware note: Nemotron 3 Nano 4B needs ~2.5 GB free; on a 16 GB machine running Docker/WSL it won't load.
