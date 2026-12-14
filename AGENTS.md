## Project: Liss — FounderCall Copilot
- **Stack**: Next.js 16, TypeScript strict, Tailwind v4, shadcn/ui
- **Auth**: Supabase Auth (email/password)
- **DB**: Supabase PostgreSQL + pgvector at `https://egcsxkqyavqarqocernu.supabase.co`
- **LLM**: OpenRouter or local Ollama (Nemotron 3 Nano 4B) via `src/lib/llmServer.ts`; default openrouter/free; local falls back to OpenRouter
- **STT**: Web Speech API (browser-native) + OpenRouter Whisper (tab audio)
- **Deploy**: Vercel
- **Styling**: Dark premium theme, gold/amber accent (#F5A623), glassmorphism cards

## Key commands
- `npm run dev` — Start dev server
- `npm run build` — Type-check + build
- `npm run lint` — Lint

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
- Solutions catalog `src/lib/solutions.ts`, client dossiers `src/stores/clientStore.ts` (localStorage), Calendly questions `src/lib/intake.ts`
- `/api/chat` actions: `coach` (live tick), `prep_client`, `recap` (`threed` for Cualificación), plus legacy ones
- Audio: self-contained 6 s segments (`src/lib/segmentedRecorder.ts`) — never re-send the accumulated recording
- Design: `docs/liss-sales-copilot.md`; status: `docs/BUILD_LOG.md`

## Routes
- Pages: `/` (landing), `/login`, `/signup`, `/dashboard`, `/dashboard/brain`, `/dashboard/call`, `/dashboard/calls`, `/dashboard/clients`, `/dashboard/playbook`, `/dashboard/prep`, `/dashboard/settings`
- API: `/api/chat`, `/api/brain`, `/api/calls`, `/api/calls/[id]`, `/api/upload`, `/api/transcribe`, `/api/stt`
