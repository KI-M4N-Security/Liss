# Liss Sales Copilot — build log (overnight loop)

Loop state for Cypher's autonomous session. Each wake: read this, do a wave, update this, commit, verify build.

## Status: WAVE 3 — DONE. Next: polish/verify loop.
Branch `feat/liss-sales-copilot`. Build: clean after Wave 3. Landing verified rendering in preview pane.

## WAVE 3 done
- AfterCallPanel: mode-aware RecapTab (scorecard / brief / proposal) default tab for sales,
  Spanish tab labels + header, business header + mode threaded into recap/followup requests.
- Settings: Business Profile card (seller/offer/pricing/included/positioning/tone/language) + ES relabel.
- Landing + dashboard: full Spanish sales framing. Root metadata + html lang=es.
- Verified: landing renders correctly in the browser pane (dark/gold theme intact).

## Remaining polish ideas (loop)
- Make SummaryTab/QuestionsTab/ObjectionsTab category labels mode-aware (currently show raw sales ids).
- Thread mode into EmailTab (currently defaults to cierre for sales — fine, but be explicit).
- Optional: live `/api/chat` smoke test with the real key; `/code-review` pass on the diff.
- Persist recap/intake/objectives to `calls` on PATCH (needs migration run).

## Done
- Design/fundamentals doc: `docs/liss-sales-copilot.md`.
- WAVE 1 (core, committed b5dc674): modes, businessProfile, prompts, api/chat, callStore, schema.
- WAVE 2 (call page, committed): mode selector + prospect loader, objective tracker + next-move
  (live polling every 25s + on each detection), objection/signal-aware detection gate (ES),
  Spanish relabel throughout, SalesCopilot.tsx components, calls POST persists meeting context
  (graceful fallback pre-migration), QuestionCard mode-aware header/categories.

## Next (in order)
7. `AfterCallPanel` — mode-aware recap tab (scorecard / brief / proposal) via `recap` action + ES follow-up.
8. Settings — Business Profile UI (offer/pricing/positioning/tone/language) + LLM config.
9. Landing + dashboard copy → ES sales framing.
10. Verify: build clean + preview-pane render + (optional) live `/api/chat` smoke; `/code-review` pass; commit each wave.

## IMPORTANT for Fran (morning)
- Re-run `supabase/schema.sql` in the Supabase SQL editor to apply the additive migration
  (new `calls` columns + relaxed category CHECKs). Without it, live persistence in sales mode
  (inserting `call_questions` with category `precio` etc.) will fail the old CHECK constraint.

## Verification rule
After every wave: `npm run build` must stay clean. Never push, never deploy, never touch live Supabase data.

## Decisions / assumptions
See doc §7. Investor mode kept but hidden. Spanish default. Offer €450 + €49/mo (configurable).
