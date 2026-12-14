# Liss Sales Copilot — build log

Branch `feat/liss-sales-copilot`. Never push, never deploy, never touch live Supabase data.
Verification rule: after every wave `npm run build` and `npm run lint` must stay clean (0 errors).

## Status: WAVE 4 "superpowers" — built, build clean, NOT yet verified against a live model or in the logged-in UI.

## WAVE 4 — sales superpowers (this wave)
Source of the method: Fran's doc "Estructura 4 fases llamada de venta…" + the 3D rule.
See `docs/liss-sales-copilot.md` §8 for the design.
- `lib/salesMethod.ts` — the 4 phases (talk targets, gates, reference questions), 3D rule, method rules.
- `lib/modes.ts` — Validar → **Cualificación** (F1-F3 + close for proposal, 10 checkpoints, 3 "síes"),
  Cierre → **Propuesta** (F4: recap A→B, price + silence, "¿es el dinero o algo más?"). Default = Cualificación.
- `lib/solutions.ts` — editable catalog: web local (450 € + 49 €/mes), Paradax Essential / Pro fundador / Bespoke.
- `stores/clientStore.ts` — client dossiers (localStorage, zustand persist): ficha, Calendly answers, 3D,
  their vocabulary, recommended solution, prep, history. Seeded with Ca Pepa Teresa.
- `lib/intake.ts` — 8 Calendly booking questions that categorize each client (sector, stack, size, pain,
  decisor, urgency, volume).
- `/api/chat` new actions: `coach` (one call per tick → phase, checkpoints, 3D + evidence, 1-3 precise
  questions, reinforce, mirror terms, solution match, alert, next move, talk estimate), `prep_client`
  (opener + 7 questions + 3D hypothesis + fit + avoid), recap `threed` (3D verdict decided by the rule,
  A→B, best solution + angle, vocabulary, follow-up in their words).
- `lib/llmServer.ts` — provider gateway: OpenRouter or **Ollama (Nemotron)**, think=false, JSON mode,
  base URL env-only, automatic OpenRouter fallback.
- Live UI (`components/call/LiveCoach.tsx`): phase rail + síes chain, 80/20 talk meter (measured with tab
  audio, estimated otherwise), "Pregunta ahora", 3D panel, alert, mirroring panel, solution match, reinforce,
  cheat sheet. Manual mode now feeds the coach (cliente/yo toggle) and can end into the recap.
- After call: 3D recap saved into the client dossier; "Preparar llamada de propuesta" moves the client to
  stage Propuesta and preloads the proposal call.
- Pages: `/dashboard/clients` (dossiers + "Preparar"), `/dashboard/playbook` (Método / Soluciones / Calendly).
  Nav renamed to Spanish. Settings: Local (Ollama) vs Nube (OpenRouter) switch.
- **Fixed (pre-existing):** mic + tab capture re-sent the whole recording every 2 s → duplicated transcript
  and quadratic Deepgram cost. Now self-contained 6 s segments, silent ones skipped (`lib/segmentedRecorder.ts`).
  Deepgram forced to Spanish (`language=es`); Web Speech `es-ES` and only used as fallback.

## Verification so far
- `npm run build`: clean, 22 routes. `npm run lint`: 0 errors (2 old warnings).
- Production server (`liss-prod`, port 3002) serves; landing OK.
- `/api/chat` error paths verified (no key → clear 400; Ollama failure → clean JSON error).
- NOT verified: model output quality (coach/prep/recap) — Nemotron can't load: 16 GB RAM with ~1 GB free
  (Docker/WSL `vmmem` ~3.8 GB); even `next dev` crashed with OOM. `OPENROUTER_API_KEY` in `.env.local` is empty.
- NOT verified: dashboard pages visually (need Fran signed in to the browser pane).

## To unblock (Fran)
1. Free RAM: quit Docker Desktop (or `wsl --shutdown`) before using Nemotron. Then Ajustes → Local → Probar conexión.
2. Or put the OpenRouter key in `.env.local` (`OPENROUTER_API_KEY`) so the server can test/fallback.
3. Re-run `supabase/schema.sql` (additive migration from wave 1) — still pending.

## Remaining polish ideas
- Signup page copy still English/fundraising.
- Summary/Questions/Objections tabs still use investor category labels.
- Sync client dossiers to Supabase (table + RLS) instead of localStorage only.
- Deepgram diarization for an accurate 80/20 meter in single-mic, in-person meetings.

## Earlier waves
- WAVE 1 b5dc674 core (modes, businessProfile, prompts, api/chat, callStore, schema).
- WAVE 2 f9bf6ae live UI (mode selector, objective tracker, next move, ES detection gate).
- WAVE 3 0ed7882 recap tab, Business Profile settings, Spanish landing/dashboard.
