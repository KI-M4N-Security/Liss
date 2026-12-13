# Liss Sales Copilot — build log (overnight loop)

Loop state for Cypher's autonomous session. Each wake: read this, do a wave, update this, commit, verify build.

## Status: WAVE 2 — in progress (UI)
Branch `feat/liss-sales-copilot`. Build: clean after Wave 1.

## Done
- Design/fundamentals doc: `docs/liss-sales-copilot.md`.
- WAVE 1 (core, committed): `modes.ts`, `businessProfile.ts`, `prompts.ts` (sales builders + legacy kept),
  `api/chat` (actions coverage/next_move/recap + robust JSON parser + mode/business threading),
  `callStore.ts` (mode/prospect/objectives/nextMove), `schema.sql` (additive cols + relaxed CHECKs).

## Next (in order)
6. Call page — mode selector + prospect loader + objective tracker + next-move panel + relabel + send mode/x-business.
7. `AfterCallPanel` — mode-aware recap (scorecard / brief / proposal).
8. Settings — Business Profile UI + language toggle.
9. Landing + dashboard copy → ES sales framing.
10. Verify: build clean + preview-pane render + one live `/api/chat` smoke; `/code-review` pass; commit each wave.

## IMPORTANT for Fran (morning)
- Re-run `supabase/schema.sql` in the Supabase SQL editor to apply the additive migration
  (new `calls` columns + relaxed category CHECKs). Without it, live persistence in sales mode
  (inserting `call_questions` with category `precio` etc.) will fail the old CHECK constraint.

## Verification rule
After every wave: `npm run build` must stay clean. Never push, never deploy, never touch live Supabase data.

## Decisions / assumptions
See doc §7. Investor mode kept but hidden. Spanish default. Offer €450 + €49/mo (configurable).
