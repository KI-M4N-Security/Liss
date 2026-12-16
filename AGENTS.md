## Project: Liss — FounderCall Copilot
- **Stack**: Next.js 16, TypeScript strict, Tailwind v4, shadcn/ui
- **Auth**: Supabase Auth (email/password)
- **DB**: Supabase PostgreSQL + pgvector at `https://egcsxkqyavqarqocernu.supabase.co`
- **LLM**: OpenRouter or local Ollama (Qwen3 4B Instruct for live; Nemotron still selectable) via `src/lib/llmServer.ts`; local falls back to OpenRouter
- **STT**: `src/lib/sttChain.ts`, cheapest first: local faster-whisper (`npm run stt`) → Groq free tier (`GROQ_API_KEY`) → Deepgram credit → OpenRouter; Web Speech API for the mic as last resort
- **Deploy**: Vercel
- **Styling**: Dark premium theme, gold/amber accent (#F5A623), glassmorphism cards

## Key commands
- `npm run dev` — Start dev server
- `npm run build` — Type-check + build
- `npm run lint` — Lint
- `npm test` — unit tests (Node's built-in runner, `src/**/*.test.ts`, no extra deps)

## Architecture notes
- All pages under `src/app/` use App Router conventions
- Auth state via React Context (`src/components/providers.tsx`)
- State management: Zustand stores in `src/stores/`
- LLM keys stored in localStorage (Settings) + optional env var fallback
- Dual-audio: Web Speech API (founder mic) + `getDisplayMedia` (tab/meeting audio) → Whisper

## v2 build status: clean (0 errors, 17 routes)
- Embeddings URL fixed, ada-002 working
- Founder Brain wired to calls (x-user-id, x-api-key, x-model headers)
- Calls persisted to Supabase (create on start, insert questions live, PATCH on end)
- AfterCallPanel redesigned: 8 tabs (Summary default, Questions, Transcript, Objections, Materials, Email, CRM, Improve)
- `generate_summary` LLM action returns summary + key numbers + sentiment
- Prep Mode: "Generate from Brain" button + Investor Prep sub-tab with form/brief
- Auth token passed through RAG pipeline for RLS compliance
- PATCH /api/calls/[id] for updating call status/duration/transcript

## Dual-Audio Capture (NEW)
- **Founder mic** → Web Speech API (real-time, existing)
- **Tab audio** (Zoom/Meet call) → `getDisplayMedia({ audio: true })` → MediaRecorder chunks → `/api/transcribe` → OpenRouter Whisper → investor text
- Both streams merged into `conversationTimeline` with speaker labels
- Transcript dedup via `lastProcessedIndexRef` in speech recognition hook
- API key: sent from localStorage when non-empty, falls back to `OPENROUTER_API_KEY` env var

## Sales copilot (v2)
- Method lives in `src/lib/salesMethod.ts` (4 phases + 3D rule); modes in `src/lib/modes.ts` (Cualificación / Brief / Propuesta)
- Solutions catalog `src/lib/solutions.ts` (restaurants: `suite-sala` Suite 690 € + 89 €/mes first, `web-local` Web 450 € + 49 €/mes as fallback;
  saved catalogs/profiles gain new built-ins and refresh untouched ones via `upgradeSolutions` / `upgradeBusinessProfile`), client dossiers `src/stores/clientStore.ts` (localStorage), Calendly questions `src/lib/intake.ts`
- `/api/chat` actions: `coach` (live tick), `prep_client`, `recap` (`threed` for Cualificación), plus legacy ones
- Audio: self-contained 6 s segments (`src/lib/segmentedRecorder.ts`) — never re-send the accumulated recording
- Design: `docs/liss-sales-copilot.md`; status: `docs/BUILD_LOG.md`

## Real-time engine (v3)
- Live model: Ollama `qwen3:4b-instruct-2507-q4_K_M` (plain transformer → appending one line costs ~0.2 s prefill)
- Instant layer `src/lib/liveMethod.ts` (no model); prompts `src/lib/livePrompt.ts` keep a FIXED prefix
  (method + tasks + context) and append-only conversation — don't put per-turn text before the conversation
- `/api/live` actions `warm` / `next_q` / `reply` (streamed text) / `deep`; GET = ready check
- Engine hook `src/hooks/useLiveCopilot.ts`; audio by sentence in `src/lib/segmentedRecorder.ts`
- Local STT: `npm run stt` (faster-whisper small, CPU) at `STT_LOCAL_URL`; `/api/stt` runs the chain in `lib/sttChain.ts`
  (failed provider skipped for a while; minutes per provider shown in the ready check)
- Design + numbers: `docs/liss-realtime.md`

## Routes
- Pages: `/` (landing), `/login`, `/signup`, `/dashboard`, `/dashboard/brain`, `/dashboard/call`, `/dashboard/calls`, `/dashboard/clients`, `/dashboard/playbook`, `/dashboard/prep`, `/dashboard/settings`
- API: `/api/chat`, `/api/brain`, `/api/calls`, `/api/calls/[id]`, `/api/upload`, `/api/transcribe`, `/api/stt`

## After-call memory (v4)
- When a sales call ends, `lib/callMemory.ts` writes the recap by itself (no button) and files it:
  client dossier (`threeD`, vocabulary, `lastMeeting`: A/B, objections, decisores, next step, promised, follow-up)
  + the call row (`calls.recap` incl. `clientId`, `summary`). `clientToPrompt` feeds `lastMeeting` to prep and live.
- Historial (`/dashboard/calls`) opens each meeting: result, transcript as bubbles, "Sacar/Rehacer resultado".
- Proposal one-pager `/propuesta/[id]` (outside the dashboard so it prints clean): draft from the dossier alone,
  "Redactar con Liss" = `/api/chat` action `proposal_doc`; price always from the catalog; numbers not in the
  dossier/catalog are flagged; any text editable in place; saved as `client.proposalDoc`.

## TwinShot bridge (v5)
- In: TwinShot's "Llamar con Liss" → `/dashboard/prep?twinshot=<leadId>&api=<base>` → `GET <api>/api/leads/<id>/dossier`
  → client upserted on `twinshotId` (only empty fields filled; `client.twinshot` refreshed) + prep from the dossier
  (hook = opener, 3D hypotheses, entry→real offer ladder, preview as proof) → redirect to the client page.
  Base URL: `api` param → `NEXT_PUBLIC_TWINSHOT_API` → `http://127.0.0.1:7777`.
- Out: when the recap is filed for a TwinShot client, `POST <api>/api/leads/<id>/call` (idempotent on `call_id`).
  Outcome: `meeting` only if Fran proposed a dated meeting and the client said yes in the next line; unsure →
  `callback`. No-answer calls: quick buttons in the after-call view. Resend from Historial.
- Offers: `offerPlan()` maps TwinShot slugs to catalog ids (`web_restaurante`→`web-local`, `pedidos_reservas_wa`→`suite-sala`),
  names/prices from the catalog; restaurants get Suite first, Web as fallback, never Web when the site is `strong`.
- Pure mapping in `src/lib/twinshot.ts` (tested), side effects in `src/lib/twinshotSync.ts`.
- Recap grounding (`groundRecapStory`): situation A/B and objections must be the client's words.
