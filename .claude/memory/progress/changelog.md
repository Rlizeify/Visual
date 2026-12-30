# Changelog

<!-- Newest first. Before 2026-11-03: git history. -->

## 2026-12-30 — No text selection

- Site-wide `user-select: none` in `global.css`; form fields still select.

## 2026-12-30 — /gym Today: simpler header, 7-day list

- Header has two buttons: Mark today complete (checks every lift, plays the
  pose; Undo complete clears them) and Rest today. "Moved here", Undo move and
  the "tomorrow" text are gone: the owner doesn't care what was moved.
- "Pain, last 21 days" removed from Today; Training still has pain history.
- The sideways 14-day strip is now "Coming up": the next 7 days as rows that
  open in place. No SQL change.

## 2026-12-29 — /ftc draft site

- Five unlisted static pages (home, plans, quiz, sample signup, partners) in
  `web/public/ftc/`, so they can move to their own domain unchanged. Nothing
  typed is sent. Prices are samples, set once in `site.js`.
- Owner's edits, same day: package only; no vendor name for the medical plan;
  "benevolent plan", never "coverage" or "sharing"; impaired-driving agreement.

## 2026-12-29 — Full audit and refactor

What and why: `AUDIT.md`. In four parts:

- **Site**: one font, one `Sheet`, one theme store (`app/theme.ts`), profile
  loading that fails loudly and retries, reset-password page, admin and API
  rewritten on shared helpers, session tokens and the QR card removed.
- **Coach database** (coach_028a-d): one rule set for the day's lifts. "Go up"
  needs 3 full sets (or all planned). Pain rules follow the lift that hurt.
  The weekly weight goal belongs to the phase, so a cut is judged as a cut.
- **Gym page**: shared data store, `call_kind`, skipped lifts don't count as
  to-do, other-gym sets shown, each tab fails alone.
- **Shared pieces**: `Segmented`, `Slider`, `lib/storage.ts`, `lib/chart.ts`;
  Investing on the site's buttons and fields. The visualizer drawer's Close
  button was hidden under the site header.

## 2026-12-29 — coach: pain swaps itself, other-gym history shows

- The pain rule flagged every lift of a muscle and only left a note. It now
  replaces the lift that hurt for 14 days and leaves the others alone.
- Lifts logged only at another gym show those sets as a start weight instead
  of "no history". SQL only (coach_026/027), no front-end change.

## 2026-12-29 — /gym PRs + ranks, site-wide font switch

- Font switch (Gothic default, Hitmarker) under Accent in the profile
  dropdown and in the phone menu. One rule for which text uses the display
  font (global.css; per-feature lists next to their styles). Admin inline
  styles follow it through `display` in theme.ts. Obsession stays Hitmarker.
- PR milestones on Deadlift, Bench, Squat, all to 315: check the lift off →
  "Ready for a PR?" → next session is the attempt (Got it / Missed).
- Ranks tab (`gym_ranks()`): Copper to Champion overall, per barbell lift
  and per muscle group; 14 badges; road to 315 per lift. Art in public/gym.
- "go up" lifts are counted and colored again: SQL had started appending
  the effort note, which broke the exact match.
- Admin toolbar wraps on phones.

## 2026-12-29 — /gym Today: muscle man

- Header figure (`components/MuscleGuy.tsx`, `lib/muscleGuy.ts`): SVG in the
  accent color, fills from the feet with each check-off, brighter on the
  day's muscles. The last check-off scrolls to the top and plays a random
  bodybuilding pose for that session; tap him for another. Lift days only.
  Skeleton + damped springs, no dependencies; honors reduced motion.
- Glow and poses are set per session label (`DAYS`), not from lift muscles:
  every session carries extra back lifts.
- Today lost its Refresh button: it reloads on open and when the app comes
  back after 10 s (other tabs keep 5 min + button). "Try again" shows only
  when an update fails.
- Headline counts progress ("4 of 8 lifts").

## 2026-12-14 — /gym: scroll lock leaked to other tabs

- Gym tabs stay mounted (hidden), so leaving Skills in Tree view kept the
  body scroll lock on every other tab until a refresh. GymPage now passes
  `active` to each tab; the tree's lock and full-page box only apply
  while Skills is the visible tab.

## 2026-12-13 — /gym Skills tree opens fitted

- Tree view now loads (and reloads) showing the whole tree, same as Fit,
  instead of zooming in on the current steps.

## 2026-12-13 — /gym Skills: full-page Tree view

- Tree view fills the space between the site header and the gym tab bar
  (`.st-full`, fixed; top/bottom measured in `useFullBox`). No card,
  border or padding. Body scroll locked while it's showing.
- `useBodyScrollLock(active)` is now reference-counted and a layout
  effect, so the node sheet can lock on top of the tree.
- List · Tree toggle overlaid top-left as 28px pills; + / − / Fit
  overlaid bottom-right (SkillTree handle: fit, zoomBy).
- Layout scales its first ring with the number of tracks (22 tracks /
  ~92 nodes). Goal text hides below 0.6×, names below 0.33×; area labels
  counter-scale. Home view frames the largest cluster of current nodes.
- Fix: a tap on a node no longer lets the browser's follow-up click
  close the sheet it just opened (touchend preventDefault on the canvas).

## 2026-12-13 — /gym Skills: Tree view

- List · Tree toggle (remembered: `mheu_gym_skills_view`, default List);
  list markup unchanged. Each view keeps its page scroll; the tree stays
  mounted (keeps pan/zoom); the open node's sheet survives a switch.
- `lib/skillTree.ts`: graph from gym_skills — root→step 1, step N-1→N,
  gates from per-node `requires` when the payload has them, else the
  track's `requires` gate its step 1 (gym_skills has no per-node requires
  today, so Muscle-up's gate lands on its step 1). Radial layout: area
  wings round a Start node, step 1 innermost; gate curves run down the
  channels between rays and across the empty middle.
- `components/SkillTree.tsx`: SVG canvas, transform written to the DOM
  during gestures; drag pan, pinch zoom, double-tap fit, tap node →
  sheet; opens on the current nodes at a readable zoom. Mastered = filled
  accent + glow + check, lit out-edges; current = outline + pulse +
  progress ring "8/10" (weakest best set vs goal reps); locked = grey +
  lock, dashed in-edges. Reduced motion: no pulse/glow.
- Sheet (tree only): Requires / Unlocks lists (tap to jump + centre),
  "Needs N more: …" on locked steps.
- Verified: 93 vitest, build, Playwright iPhone emulation 375/430 with
  CDP multi-touch. No WebKit here.

## 2026-12-13 — /gym Body: weight chart time-scale controls

- Presets 1W·2W·4W·3M·1Y·All in one non-wrapping row (44px, fits 320+),
  default 4W, remembered (`mheu_gym_weight_range`).
- x-axis starts at the first weigh-in in range (real date labelled), ends
  today; goal band anchor unchanged.
- 7-day avg dropped inside weigh-in gaps >7 days and split there; faint
  dashed connector marks the gap (`lib/weightChart.ts`).
- LineChart `view`/`zoom`: pinch zoom, horizontal drag pan, tap-and-hold
  scrub, double-tap reset, ctrl+wheel / sideways wheel on desktop; limits
  first weigh-in..today, min 7 days; presets show no active state while
  zoomed; y rescales to visible points; labels' decimals follow the step.
  Vertical drags stay page scroll (pan-y + touchmove cancelled only for
  owned gestures).
- Change stat taps through this week → 2 → 4 weeks (avg vs N weeks back,
  goal scaled), remembered (`mheu_gym_change_weeks`).
- Verified: 88 vitest (new weightChart tests), build, Playwright Chromium
  iPhone emulation 375/430 with CDP multi-touch. No WebKit here: not run
  in real iPhone Safari.

## 2026-12-08 — /gym: Food and Pantry removed

- Food/Pantry tabs deleted; nav = Today, Skills, Body, Training
  (old ?tab=food/pantry links fall back to Today). No calls to gym_food,
  gym_pantry, gym_meal_eaten, gym_set_stock. Dropped their types,
  meals_today / use_up_today, slotLabel / money / wallTime, bowl/box icons
  and food/pantry-only CSS. Body this_week unchanged (kcal/protein still
  come from chat-logged daily totals).

## 2026-12-08 — /gym: schedule is a queue, 14-day strip

- "Next 14 days" (two rows of 7, day-of-month on each). Tags from
  override/note: lift+moved "Moved here", lift "Extra lift day", skip
  "Rest" (`dayTag`); old swapped / swap_with handling removed.
- Every previewed lift day: "Do this today" (gym_swap_day → 14-day
  schedule, re-rendered) + "Rest this day"; Undo move / Undo rest / Undo
  (extra lift) = clear. Today keeps "Rest today".
- Verified with mocked RPCs (Playwright 390px).

## 2026-12-08 — /gym: Rest on swapped / carried-forward days

- Shared `DayButtons` (Today hero + day preview): a lift day always shows
  Rest (gym_set_day skip, p_date), swapped or extra lift days included,
  with Undo swap / Undo beside it; a rested day shows Undo rest (clear).
  Today now passes p_date too. Preview stays open and re-fetches gym_day;
  Today re-fetches gym_today. Flag "Skipped" → "Rest day".
- Verified with mocked RPCs (Playwright 390px): states and calls as spec.

## 2026-12-07 — /gym: Skills tab, calisthenics, measurements, filters

- Today: Meals, Use-up and the weigh-in box removed (Food / Pantry; the
  weigh-in is now the top of Body, logged-today read from the trend).
  "Calisthenics · tonight at home" (brief.skills[]) under the lifts, also
  in the day preview (`components/SkillItems.tsx`); lifts outside the swap
  window still say "Swapped from X".
- New Skills tab (6 tabs): gym_skills tree by area, vertical node chains,
  "Unlocks after" checklist, node sheet with gym_skill_mark (mark / Undo,
  re-render from the returned payload). Reuses the swipe sheet.
- Body: this_week card only; Measurements (latest with change since first
  / last in --pos/--neg, per-site chart, Navy body-fat card, add form that
  prefills that date's values and sends only changed fields; cleared =
  inches null). gym_log_measurements result patched in place.
- Training: Muscle / Position filters (none = "Fixed"); holds show `30s`;
  is_skill exercises in teal.
- Tokens: `--skill` #0f766e (fills/lines), `--skill-text` #5eead4 (text;
  #0f766e is 3.5:1 on dark, under AA for text), `--skill-on`, `--skill-weak`.
- Verified: tsc, vite build, 76 vitest, Playwright at 320/390/1280 against
  mocked RPCs (no console errors, no horizontal overflow, mark/undo,
  measurement payload, filters). Not run against the live DB.

## 2026-12-06 — Signal colors, gym check-offs, Alerts removed

- `--pos` / `--neg` per accent (red green/amber, teal gold/coral, purple
  green/orange); user can pin either (account menu, 6 colors + Auto).
  `--success`/`--danger` follow them site-wide. localStorage `mheu_pos/neg`
  + pre-paint (new CSP hash) + `profiles.signal_pos/neg` (migration
  20261206150000 APPLIED via MCP, verified). AUDIT.md contrast rows added.
- /gym: Alerts section gone (Today + previews). Lift names = accent.
  Today rows have a done box → collapse to name in --pos; device-only
  (`mheu_gym_done:<date>`, slot → exercise; older dates pruned).
  Pain / light-headed / plateau flags = --neg.

## 2026-12-06 — Swipe-down to dismiss on the /gym Swap sheet

- `src/lib/swipeToDismiss.ts`: `useSwipeToDismiss` (grabber/header drag via
  pointer capture; list pull only at scrollTop 0; dismiss = `shouldDismiss`
  >25% height or >0.5 px/ms; 250ms out / 200ms back; reduced motion instant;
  disabled while busy) + `useBodyScrollLock` (position:fixed, iOS-safe).
- Gotcha: Chrome treats a moving release on a touch-action:none zone as a
  fling and eats the next tap; cancelling the zone's touchmoves fixes it.
  Velocity uses event.timeStamp (CDP tests must pass `timestamp`).
- Investing's `inv-sheet` doesn't use it yet (own inline sheet).

## 2026-12-06 — /gym: per-lift exercise swap (front end)

- Swap button on lift rows (Today + previewed days, yesterday..+14 by the
  SQL `today`). Bottom sheet from `gym_swap_options`: Same position /
  Other {muscle} lifts (RPC rank order, showing row hidden), rep range,
  last sets or "No history", Next in rotation / Plateaued tags.
- Tap = `gym_swap_exercise(date, sort_order, name, false)`; "Use from now
  on" confirms then sends keep=true; planned lift on a swapped row = undo.
  "Swapped from X" + Undo read only from server `swapped`/`default_exercise`.
- Returned session = `fn_morning_brief(date)->'session'`, same shape; put
  into that view's data with `useGym().mutate` + `withSession` (no refetch).
- DB untouched. `lib/swap.ts` (+ tests), `components/LiftSwap.tsx`.

## 2026-12-06 — /gym lifts: rep range + "Beat N"

- Lift rows show "3 sets · 8–12 reps" from the brief's rep_low/rep_high;
  "same weight, beat reps" reads "Beat {top_reps}". Aim line uses the lift's
  rep_low instead of the global rep floor.

## 2026-12-06 — /gym Today: day preview + swap

- Strip days are buttons; tapping one previews it via `gym_day(p_date)`
  (coach_015, applied from chat; not in this repo): label, alerts, lifts.
- "Do this today" on a previewed lift day calls `gym_swap_day`; the returned
  schedule updates the strip at once, then Today reloads. Hidden on the day
  already swapped with today.
- Swapped days (note 'swapped') tagged in the strip; "Undo swap" uses
  `gym_set_day('clear', date)`, which clears both halves. Errors (e.g. "Not a
  lift day") show inline.

## 2026-12-06 — /gym Pantry: drop allergies/preferences

- Owner feedback: he knows them and Claude handles them in chat. Removed from
  the Pantry tab; coach_014 (applied) stops gym_pantry() returning them.

## 2026-12-06 — /gym coach dashboard (stages 1 + 2)

- Migrations coach_012 (owner id, 'gym' grant for the owner, `coach.gym_role`,
  `public.gym_today/body/training/food/pantry`, writes `gym_log_weight`,
  `gym_set_day`, `gym_meal_eaten`, `gym_set_stock`) and coach_013 (rep floor in
  gym_today). Applied via MCP; verified in pg_catalog and as owner / granted
  non-owner / ungranted / anon (writes tested inside rolled-back transactions).
- `features/gym/`: five tabs (Today, Body, Training, Food, Pantry), bottom tab
  bar on phones, hand-drawn SVG charts (no chart library), empty states,
  "Updated" time, refetch when the phone returns after 5+ minutes.
- Registry `grantOnly` flag; 'gym' in `lib/features.ts`; noindex header + meta.
- Meal ticks write `food_log` rows with `source='plan'` (and deduct pantry via
  the existing trigger); unticking deletes only those rows.

## 2026-12-05 — Remove Fund tab and Casino

- Deleted `features/fund`, `features/casino`, `api/_handlers/{fund-market,casino,admin/casino}.ts`,
  `components/Tour.tsx` + `lib/tour.ts`, `ChipRequestsTab`, rewrites, `--cmap-*` and
  casino tokens, `chip`/`lock` icons, `plotly.js-gl3d-dist-min`. Cron market-snapshot
  now refreshes only the Investing snapshot; keepalive unchanged.
- Song 2FA decoupled (comments + admin label only); its table and grant are kept.
- Migration `20261205000001_drop_fund_casino.sql` APPLIED (owner ran it after a
  fix: casino functions dropped before their row-type tables). 10 tables +
  9 functions gone; fund_unlock_songs (5), its policy, 2 'fund' grants kept.

## 2026-11-08 — Fund bookmarks + casino link

- `features/fund/components/Bookmarks.tsx`: section bookmarks (fixed left
  rail from 75rem, sticky scrolling strip under the nav below that),
  highlighted by IntersectionObserver.
- Small "What if I took the balance to the casino?" link beside the What-if
  heading → `/casino`.

## 2026-11-08 — Casino sound + Liftoff fix

- Liftoff: curve drawn from the unrounded climb (the cents-floored one made
  a staircase that flipped the craft's heading every frame); plume fixed to
  the craft's tail; plot capped at 44rem.
- `features/casino/lib/sound.ts`: synthesized Web Audio effects (chip,
  deal, flip, wheel ticks, win/lose, countdown, rocket rumble tracking the
  multiplier, crash). Own output-only AudioContext, not the visualizer's
  analyser pipeline. Sound on/off toggle on /casino (localStorage).

## 2026-11-08 — Casino motion + Liftoff

- Cards deal in face down and flip (`components/motion.tsx`: FlipCard,
  useStagger with absolute appear times, useUntil). Blackjack plays the deal
  in order (you, dealer hole, you, dealer up); buttons, totals and results
  wait for the cards; wallet balance held until they land (`HoldBalance`).
- Blackjack re-splits pairs up to 8 hands (split aces one card each).
- Ride the Bus: card wobbles while drawing, then flips after a beat.
- Roulette: real table layout (landscape ≥768, upright on phones), SVG
  wheel in single-zero order spins to the server's pocket over 5.2 s.
- Liftoff (original crash game): server-held bust point (3% edge), climb
  e^(0.00006·ms), 2 s launch countdown, auto cash-out, ticks every 600 ms.
  Needs migration 20261108000005 (adds 'crash' to casino_tables.game).
- Fixes earlier today: 0dd42e5 (blank screen on unplayed tables), 9074d82
  (.js imports — the API was down for all routes for ~10 min).

## 2026-11-08 — Casino (/casino)

- Migration 20261108000004_casino.sql (NOT APPLIED): wallets (50,000 start,
  fund members 0), chip log, chip requests, tables (public state), secrets
  (deck, no grants), hands (own hole cards), RPCs casino_wallet,
  casino_request_chips (authenticated) and casino_commit / casino_solo_table /
  casino_fund_pull / casino_decide_request (service role only). Realtime on
  tables, hands, wallets, requests.
- Engines `features/casino/lib/`: blackjack (5 seats, shared 6-deck shoe,
  S17, 3:2, double, one split, peek), no-limit hold'em (6 seats, side pots,
  timeouts), single-zero roulette, ride the bus. 14 Vitest cases.
- `api/_handlers/casino.ts` (`/api/casino`) deals with crypto.randomInt and
  commits with optimistic version retries; `admin/casino.ts` for super-admin
  approvals (Admin → Chips). Still 2 functions.
- Fund pull (owner decision): sets a member's chips to their own capital
  share (resets the balance), once per newer ledger row (max entry_date).

## 2026-11-08 — Fund guided tour

- `components/Tour.tsx` (+ `tour.css`): reusable spotlight tour — blurred
  fog panels around one selector target, card with Back/Next/Skip,
  arrows/Esc, focus trap, skips missing targets. `lib/tour.ts`: per-device
  done flag + replay event.
- `/fund`: 17 steps (`features/fund/tourSteps.ts`), auto-runs once per
  device; "Replay tutorial" in the account menu, shown only on /fund.

## 2026-11-08 — Fund live market + macro data

- Migration 20261108000003 `fund_market` (one row, RLS has_feature('fund'),
  server-written) — applied by owner (SQL Editor), verified.
- `api/_handlers/fund-market.ts` (`?_route=fund-market`, Bearer + fund
  grant, 12h stale refresh, serves live unpersisted until the table exists);
  weekday market-snapshot cron also refreshes it. Sources keyless: Yahoo
  ^SP500TR → ^GSPC → FRED SP500 monthly; FRED DGS3MO, DFF, CPIAUCSL. No
  FRED key needed, no CSP change (browser only calls /api).
- `/fund`: S&P 500 benchmark line + beta/alpha/correlation/beat-rate in
  Projections, "S&P 500" preset (10y moments), T-bill as Sharpe/Sortino rf,
  risk-free + CPI stats, CPI as default yearly raise for new what-if flows.
- Fix 82da358: the grant check used auth.getUser(), which 403s
  (session_not_found) on tokens whose session was ended elsewhere though
  RLS still accepts them; now rpc has_feature('fund') as the caller.

## 2026-11-08 — Fund what-if

- `features/fund/lib/whatif.ts`: scenarios of one-time / recurring
  (monthly, 3, 6, 12, every N months; count; yearly raise; split)
  deposits and withdrawals on the forecast's market model and draws;
  per-member accounts, shortfalls, "ahead by" vs doing nothing; safe and
  balance-flat monthly withdrawal by bisection.
- `components/WhatIf.tsx`: scenario tabs + editor (saved per device in
  localStorage `mheu_fund_whatif_v1`), comparison chart and table.
- Seed financial data removed from git (repo is public); push of bd7dd6a
  blocked by the auto-mode classifier — owner pushes.

## 2026-11-08 — Fund ledger and analysis

- Migration 20261108000002: fund_members (stone, cayden), fund_entries
  (deposit/withdrawal/gain, optional percent split, author stamped by
  trigger), fund_entry_history (trigger log), RLS has_feature('fund') +
  Feature gate, Realtime. Seed rows loaded once; kept out of git (public repo).
- `features/fund/lib`: ledger (capital accounts, pro-rata gains), analytics
  (TWR, IRR, vol, drawdown, Sharpe/Sortino, skew/kurtosis, trend,
  derivatives 1–4, integral), projection (seeded lognormal Monte Carlo,
  recency weight, doubt, fade, withdrawals, Greeks, 3D grids).
- UI: shares, spreadsheet + form ($ or % gains), change log, stats,
  forecast fan chart (jet), month scrubber with projected shares, Greeks,
  3D likelihood/outcome surfaces, stacked calculus. Plotly gl3d 4.1.2
  (lazy). `--cmap-0..8` tokens.

## 2026-11-08 — Fund tab song unlock

- `fund` feature key, `/fund` placeholder (`features/fund/FundPage.tsx`),
  registry `songUnlock` flag: nav lists it only while Spotify plays an
  unlock song; Gate opens it only then, latches open after.
- `app/songUnlock.ts`: song list from `fund_unlock_songs` (RLS: fund
  grant only), fuzzy title+artist match, status keyed to the user id.
- `services/spotify/polling.ts`: ref-counted start/stop, `artistNames`,
  204 responses timestamped. Migration 20261108000001 applied (owner) and verified.

## 2026-11-08 — Security hardening, feature permissions, bare landing (uncommitted; DB unapplied)

- Landing: hero + tiles removed; full-screen grid with a pointer-following
  accent light (rAF, reduced-motion aware). `showOnLanding`/`landingRoutes` gone.
- Found: any signed-in user could PATCH profiles.is_admin=true (table-wide
  grants). No abuse in audit_log. Fix in migration 20261107000001.
- Per-feature access: `public.feature_access`, `lib/features.ts`, registry
  `feature`, Gate + nav, admin Users modal checkboxes, RESTRICTIVE RLS
  `has_feature()` on obsession_*, investing tables, spotify_tokens.
- Passwords: `lib/password.ts` (12+, 4 classes, common list, HIBP) on
  signup, admin force-set (client + API). Username sign-in lockout.
- Admin grant/revoke restricted to super admins. CSP + security headers.
- apply_migration was declined twice by the permission layer — migration
  20261107000001 is NOT APPLIED. Deploying the code first is safe
  (features fall back to defaults) but the is_admin hole stays open.

## 2026-11-03 — Full refactor to finished state (code live; DB unapplied)

Commits 96ae7c4..HEAD on main. Strava cut; token theme + accent toggle;
route registry, single shell, landing; lazy routes (main 762 → 121 KB
gz); visualizer HUD + audio picker; Investing red/green + guest merge;
Obsession red; responsive Playwright suite; knip/depcheck cleanup.
Accent migration 20261103000003 + Strava drops added, all UNAPPLIED.
Details: AUDIT.md "Refactor complete".

## 2026-11-03 — Phase 1 cuts (code live; DB drops unapplied)

Commits bc2a4f9..9354aed on main, auto-deployed via Vercel git
integration. Keepalive extracted to its own cron; Life Scores, H/E tabs,
cable audio route, orphans, recharts, stale docs, /api/settings removed;
admin = users/passwords/presets via section registry; /api/auth writes
`users` with service role. Drop + users-lockdown migrations committed
UNAPPLIED (no service key → no backups). Details: AUDIT.md "Phase 1".

## 2026-11-03 — Audit v2 (re-run with unslop skill)

Installed the `unslop` UI design skill (heydamir/unslop @ a6f121e,
CC BY 4.0) to `~/.claude/skills/unslop` (cloud container only — not in
repo). Re-ran the Phase 0 audit against `5200ea1` + an unslop design
audit → `AUDIT-2026-11-03.md` (uncommitted). Corrections to v1: a
`?debug=throw-theme` throw exists in `LifeScoresTab.tsx`; fonts use
`font-display: block`; 5 @media not 3; investing migration IS applied
live; admin-login "logged/throttled" copy is not enforced server-side.
tsc 0, vitest 64/64, build 3,794 KB / 772 KB gz. No source changed.
