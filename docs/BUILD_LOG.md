# Liss Sales Copilot — build log

Branch `feat/liss-sales-copilot`. Never push, never deploy, never touch live Supabase data.
Verification rule: after every wave `npm run build` and `npm run lint` must stay clean (0 errors).

## Status: WAVE 7 "TwinShot bridge" — build + lint + 11 tests clean, verified against a TwinShot stub; real TwinShot endpoints pending.

## WAVE 7b — Restaurant Suite + unified offer ids (2026-12-16)

- Catalog: `suite-sala` (web + live room plan, bookings, menu, WhatsApp, reviews, from the phone; 690 € + 89 €/mes) leads;
  `web-local` (Hub template, 450 € + 49 €/mes) is the fallback, never for a restaurant whose site is better than ours.
- Business profile carries the value framing (replaces phone/WhatsApp-on-paper bookings, double bookings, empty tables;
  the owner sees the night on the phone; preview bookings are sample data).
- TwinShot slugs mapped to catalog ids; prep, lead card and prompt show the catalog's names and prices.
- Saved catalogs/profiles (localStorage + cloud) pick up the new built-ins without losing Fran's edits.
- Verified with the real dossier of lead 1487: card + prep lead with the Suite at 690 € + 89 €/mes, Web as fallback.
- Seen, not fixed: "Volver a preparar" (small model) invented an anecdote and "15-20 reservas por noche" in the prep.

## WAVE 7 — TwinShot bridge (daily shots)

- `/dashboard/prep?twinshot=<id>&api=<base>` imports the lead dossier into a client (upsert on `twinshotId`), pre-fills
  the prep and opens the client page with a "Desde TwinShot · lead #id" card. Fetch failure → one line + retry.
- After the call the recap is POSTed to TwinShot (`/api/leads/<id>/call`), status shown in the result view;
  quick outcomes for calls with nothing to recap; send/resend in Historial (same `call_id` → deduped).
- Recap grounding: situation A/B fall back to the client's literal sentence; "no menciona…" objections dropped.
- `npm test`: dossier→client, prep, dates, meeting detection, outcome mapping, report body, recap grounding.
- Verified against a stub on :7799: 404 lead → clear line; import ×2 → one client; typed call → `meeting`,
  `next_date` 2026-12-17, client quotes in 3D; redo + resend → 1 record; voicemail → `no_answer`; stub down → error shown.

## Status (previous): WAVE 6 "after-call memory + zero-budget STT" — build + lint clean, verified typed in the logged-in UI; live voice not yet tested.

## WAVE 6 — after-call memory, proposal document, zero-budget STT

- **STT chain** (`lib/sttChain.ts`): local Whisper → Groq free tier → Deepgram credit → OpenRouter. Rate limit →
  skip until reset; 402 / bad key → skip 6 h; other errors → 30 s. Silence from Deepgram no longer falls through
  to paid Whisper. Ready check "Escucha" shows who transcribes, the reserve, and minutes used per provider.
  Verified: local up → `local`; local down → `deepgram` (and skipped next time); no provider → clear message;
  bad Groq key → "clave no válida".
- **After-call memory** (`lib/callMemory.ts`): the recap runs on its own when a sales call ends (~25 s on Qwen 4B,
  in the background) and files `lastMeeting` (A/B, objections, decisores, next step, promised, follow-up) in the
  dossier, which the prep, the live prefix and the proposal read. Client page: "Lo que dejó la última reunión".
- **Historial**: each meeting opens with its result, the transcript as bubbles, and "Sacar/Rehacer resultado" for
  older calls; links to the client and the proposal.
- **Proposal** `/propuesta/[id]`: draft from the dossier alone; "Redactar con Liss" (~20 s) writes headline, today,
  goal, 3 steps, why, answers to their objections, next step; price from the catalog; ungrounded numbers flagged;
  editable in place; print / PDF.
- Fixed: the app font (`--font-sans` referenced itself → everything rendered in Times New Roman).
- Verified typed (Ca Pepa Teresa): end call → recap saved to dossier + call row automatically → Historial detail →
  proposal written and rendered.


## WAVE 5 — real-time (built, build + lint clean, verified typed in the app)
Design and measurements: `docs/liss-realtime.md` §6.
- Live model → Qwen3-4B-Instruct-2507 (incremental prefill 0.15–0.3 s vs 4.6 s on Nemotron's hybrid layers).
- Three speeds: instant method layer in the browser (`lib/liveMethod.ts`), event-driven micro-tasks with a fixed
  prompt prefix + streaming + abort (`/api/live`, `hooks/useLiveCopilot.ts`), deep 3D pass only in pauses.
- Replaced the 20 s `refreshCoach` poll and per-utterance `detectQuestion` LLM call for sales meetings (legacy
  `/api/chat` actions kept; non-sales modes still use `detectQuestion`).
- Reply card streams the answer; invented figures are flagged; ready check + freshness badge.
- Audio by sentence (AudioWorklet VAD) for mic and tab, results in spoken order; local Whisper service
  `tools/stt-local` tried first in `/api/stt`.
- Measured in app: client line → next question 1.0–1.3 s; first word of a reply ~0.4 s.

## WAVE 4 — sales superpowers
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

## 2026-12-14 — new Supabase + local Nemotron, verified end to end

**Supabase** (project `liss`, Kiman org, eu-central-1): schema applied, 10 tables + `match_documents` respond with RLS,
redirects for localhost 3000/3001/3002, email confirmation ON. Cloud sync of clients / catalog / business profile.

**Local model**: `LLM_PROVIDER=ollama` + `NEXT_PUBLIC_LLM_PROVIDER=ollama` make Nemotron 3 Nano 4B the default.
Needs WSL/Docker stopped on this 16 GB machine (then ~3 GB free; model runs fully in the GTX 1660's VRAM).
Timings: coach tick 9-30 s, 3D recap ~10 s, Preparar ~20 s.

**Guardrails that keep a 4B model on the method** (`lib/salesMethod.ts`):
- the "síes" (marco, confirma dolor, prioridad 1-10, fecha, presupuesto, decisor, cierre) are detected from the
  conversation itself (Fran frames/recaps/asks → client says yes or gives a number), never trusted to the model
- other checkpoints need a quote that is really in the conversation
- 3D level ≥ 2 needs the client's own words; a paraphrase is replaced by the client's literal sentence for that D,
  or demoted to "indicio" if the client never said it
- the method decides the next move at each gate; premature "agenda la propuesta" is replaced by the current step
- suggested questions never repeat what Fran asked or echo the client's own question
- mirroring / vocabulary keep only the client's literal expressions (no Fran lines, no duplicates, no bare "sí")
- Preparar opener = the model's hook + Fran's F1 frame verbatim; no invented facts; no two questions alike

**Verified in the app (logged in, Ca Pepa Teresa, typed meeting)**: Preparar → cheat sheet in the call → coach ticks
F1 1/1, F2 4/4, F3 2/2 with síes 3/4 → "Tiene las 3D" → recap PROPUESTA (3/3 runs) → "Preparar llamada de propuesta"
moves the client to `propuesta` and preloads the Propuesta meeting → call row saved with objectives + recap.

**Not verified**: live microphone / tab audio (the browser pane blocks the mic), the Propuesta call itself,
Deepgram with the new segmenting on a real call.
