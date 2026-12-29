# Decision Log

<!-- Newest first. Format: -->
<!-- ## YYYY-MM-DD — Decision Title -->
<!-- **Context**: Why this came up -->
<!-- **Decision**: What was decided -->
<!-- **Reasoning**: Why this choice over alternatives -->

## 2026-12-06 — /gym: feature tab over a single-owner coach schema
**Context**: Handoff asked for an owner-only /gym over the `coach` schema
(25 tables, no user column; the 4:08 AM brief and claude.ai chat read and
write it). Owner wanted it as a normal per-user feature tab instead.
**Decision**: 'gym' feature grant + `grantOnly` route flag (no tab and a
redirect home without the grant). Data stays single-owner:
`coach.coach_settings.owner_user_id`; `public.gym_*` raise without the
grant and return `{role:'viewer'}` for non-owners. Owner chose this over
adding user_id to every coach table ("purpose-build it for me").
**Reasoning**: Zero change to functions the daily brief depends on; true
multi-user later is one contained migration if ever needed.

## 2026-11-08 — Per-feature access via feature_access + has_feature RLS
**Context**: Owner wants checkboxes per tab per user; only Visualizer and
Investing on by default; future tabs (fund, gaming) admin-granted.
**Decision**: One row per grant in `public.feature_access`; keys are free
text listed in `web/src/lib/features.ts` (no migration per new tab).
Defaults inserted by `handle_new_user`. Admin stays `profiles.is_admin`.
Enforcement is RLS (RESTRICTIVE "Feature gate" policy per table), UI gate
is cosmetic. Investing stays guest-usable; the grant governs signed-in use.
**Reasoning**: Rows (not a bool column per feature) let new tabs ship with
code only; RESTRICTIVE policies AND with existing per-user policies
without rewriting them.

## 2026-11-03 — Phase 1 cuts: keepalive standalone, admin registry, Strava kept

**Context**: Owner cut Life Scores, H/E tabs, the cable audio route, and slimmed admin.
**Decision**: Keepalive is its own cron job (`?job=keepalive`, daily) so it never
depends on a feature. Admin tabs come from `features/admin/sections.ts`. Strava
OAuth stays despite "cut connectors" because Obsession Training uses it.
`/api/settings` removed instead of migrated (it never worked). DB drops written
as an unapplied migration — no service key for backups.
**Reasoning**: Never couple the anti-pause ping to optional features; one-entry
admin extension; owner also said Obsession stays untouched, which wins for Strava.

## 2026-10-28 — /investing market data + model conventions

**Context**: /investing needs SPX spot and a risk-free rate with no
paid feed, and a model the user can reason about.

**Decision**: Shared `market_snapshot` table written only by the
server (cron weekdays 21:30 UTC + on-demand refresh when >6h old via
`/api/market-snapshot`). SPX from Yahoo chart API (needs a browser UA,
bare requests 429) with FRED SP500 CSV fallback; full Treasury par
curve stored, converted bond-equivalent -> continuous and linearly
interpolated per time-to-expiry. Failed sources carry the previous
value forward. Model: European BS, calendar days / 365 on UTC date
math, constant IV solved at spot_at_entry on the entry date, global
IV shift in decimal vol points (`iv_shift` 0.05 = +5 vol).

**Reasoning**: No-key sources only; Stooq refused connections from the
build environment. Solving IV at entry spot (not today's spot) keeps
the premium/spot pair consistent; edit has a "re-mark at current spot"
option for fresh quotes. IV solver rejects by bracket ([1%,300%]) not
strictly by intrinsic, so valid deep-ITM European puts (which trade
below intrinsic) still solve; premiums below intrinsic that no vol can
reach get a 'below intrinsic' error.

## 2026-06-06 — Consolidate 12 Vercel functions behind 2 dispatchers

**Context**: Vercel Hobby ceiling is 12 functions. The API had exactly
that — 6 admin endpoints (`admin/{users,leaderboard,tooltips,scoring,presets,oauth}`),
5 user endpoints (`auth, oauth, scores, settings, health`), 1 cron
(`cron/recompute`). Any new feature with its own endpoint would force
a tier upgrade or another fold-in scramble (already done twice — Strava
into oauth.ts, keepalive into cron/recompute.ts).

**Decision**: Two dispatchers — `api/index.ts` (user + admin, fanned
out by `?_route=`) and `api/cron.ts` (scheduled jobs, fanned out by
`?job=`, CRON_SECRET gated at the top). Handlers moved to
`web/api/_handlers/{auth,oauth,scores,settings,health,cron/recompute}.ts`
and `_handlers/admin/*.ts`. `vercel.json` rewrites preserve every
legacy frontend URL (`/api/auth`, `/api/admin/users`, etc.) and inject
`_route` server-side without clobbering existing `?action=` params.
Per-handler auth (requireAdmin / requireAuth / CRON_SECRET) preserved
verbatim. Five sequential bisectable commits, each deployed and smoke-
checked, no forward-fixes.

**Reasoning**: `_route` (not `?action=`) because handlers already use
`?action=` as their sub-route discriminator (lookup-email, strava-sync,
recompute-stale, etc.) and merging on the same key would collide.
Underscore-prefixed paths (`_handlers/`, `_admin.ts`, `_db.ts`, …) are
excluded from the function deploy by Vercel convention — they ship as
plain TS modules imported by the dispatchers. Final deploy: exactly
2 lambdas (`api/cron`, `api/index`), leaving headroom for future
features. Two-`_admin.ts`-helpers footgun (`web/api/_admin.ts` BIG vs
`web/api/admin/_admin.ts` SMALL — only `presets.ts` uses SMALL)
preserved with an inline comment to prevent regression. Full design +
file map: `decisions/api-function-consolidation.md`.

## 2026-05-25 — OBSESSION: hidden subtree + DOM-only theme override

**Context**: Stone wanted a hidden, per-user, AC-130-locked
self-discipline tool — five surfaces (meditations, training, lifts,
amor, settings) accessible only via easter egg. Needed to avoid
permanently flipping the user's chosen theme, avoid pushing past
the Vercel Hobby 12-function ceiling, and avoid disturbing the
existing routing.

**Decision**: Egg keystroke listener (`useObsessionEgg`) mounted
in `AppRoutes` routes to `/obsession`. `ThemeOverrideProvider`
mutates `document.documentElement.dataset.theme` on mount and
restores on unmount — never calls `setTheme()`, so the user's
preferred theme persists. 11 `obsession_*` Supabase tables with
RLS `auth.uid() = user_id`. Strava OAuth folded into existing
`api/oauth.ts` (no new function). Spotify routing gate exempts
`/obsession/*` via early-return. 7-min discipline reads elapsed
from wall time so backgrounded tabs snap correctly. Export uses
Blob downloads (no JSZip / papaparse deps).

**Reasoning**: Subtree theme override scopes the AC-130 look to
the feature without writing through ThemeContext. Per-user RLS is
the minimum-surface privacy enforcement. Folding Strava avoids
paying for Vercel Pro. Full reasoning + file map:
`decisions/obsession-architecture.md`. Pattern abstracted at
`patterns/obsession-feature-pattern.md`.

## 2026-05-25 — AC-130 Thermal full theme replaces stub

**Context**: AC-130 Thermal was a one-screen "coming soon" stub with
all surface components returning null. Stone wanted the third
sibling theme built out at the same level as Frutiger Aero and
Asian Vibrant, against the L3Harris gunship reference imagery
(`web/public/reference/AC130-reference.JPEG`, `ac130-reference-2.jpg`).

**Decision**: Built full theme at `web/src/themes/ac130-thermal/`.
B612 Mono via Google Fonts. New `--ac-*` token namespace
(15+ tokens: voids, HUD green family, amber, IR red, thermal
white-hot stops, frame wires, scan-line backgrounds, glows,
vignette). Persistent `Decorations.tsx` HUD layer: live UTC
timestamp + mode + offset (top-left), drifting lat/lon + alt +
LOS (top-right), compass tape (top-center desktop), FIRE/LASER/
BORE/SEE status block with occasional flicker (bottom-right),
N:OFF—DISARM literal (bottom-left), L1514 RDY timer (bottom-
center), thermal hot-spot blobs, scan-line drift, vignette.
Single shared RAF, FRAME_GATE 33ms, gated by reduced-motion +
document.visibility, mobile-degraded under 600px. All 11 surface
components built with HUD chrome (5 surface classes:
`.ac-hud-frame`, `.ac-wire-button`, `.ac-bracket-tab`,
`.ac-hud-text`, `.ac-thermal-bar`). User accent intentionally
muted — appears only on avatar borders, active nav tab frame,
feed-row usernames, focus rings. Prior stub archived at
`web/src/archive/ac130-thermal-stub/`.

**Reasoning**: Three distinct moods now in the theme switcher
(glossy/wet vs warm/painted vs cold/exact). HUD vocabulary keeps
the user accent muted because an arbitrary accent would break
the gunship illusion. WaveformBar uses pure grayscale white-hot
mapping — signal amplitude → thermal emission — as the one
indulgence; everywhere else is wire chrome only. Full design
language: `decisions/ac130-thermal-design-language.md`. Build
audit: `progress/ac130-thermal-build-audit.md`.

## 2026-05-25 — Pre-authorize .md edits via project settings

**Context**: Permission prompts for memory file updates interrupt
long sessions. Stone wanted .md edits auto-approved.

**Decision**: Created `.claude/settings.json` with allow-list for
`Edit(.claude/)`, `Write(.claude/)`, and root markdown files. Project-
level config (committed), applies to all sessions.

**Reasoning**: Markdown is low-risk, high-frequency, reversible via
git. Code changes still require normal prompts. Prefix matching only
(no `*.md` glob), so only .claude/ and root docs are covered. See
`md-permissions.md` for full rationale.

## 2026-05-25 — Boot sequence contract: LoadingScreen owns first paint

**Context**: After `aff02d1` (Spotify token persistence), refreshing
on `/m` briefly routed through `/spotify-login` before snapping back.
LoadingScreen did not cover the gap. Three racing effects in App.tsx
read `mem` synchronously before `setUserAndHydrate` finished.

**Decision**: Add a Spotify hydration state machine
(`idle | loading | linked | not-linked | error`) to `AppRoutes`.
A derived `booting` flag combines `authLoading`, `/callback` in-flight,
and `spotifyHydration === 'loading'`. While `booting`, LoadingScreen
is the only thing on screen and all routing decision effects bail.
A single post-boot effect makes ALL routing decisions; the previous
three racing effects collapse to one.

**Reasoning**: Token state changes in module-level memory don't
trigger React re-renders, so any synchronous check from an effect is
fundamentally racy. Lifting the state into React (the state machine)
makes hydration observable and lets all routing collapse into one
clearly-ordered effect. `setUserAndHydrate` now races an 8s timeout
so a dead Supabase can't block boot indefinitely. Full contract:
`.claude/memory/decisions/boot-sequence-contract.md`.

## 2026-05-24 — Asian Vibrant polish pass: saturated woodblock direction

**Context**: The "monk's scriptorium" rebuild shipped earlier today
was restrained and low-density. Stone reviewed against two reference
images (`web/public/reference/dragon-reference.jpg` and
`pink-reference.jpg`) and flagged four concrete bugs (viewport
backdrop, flat dragon stroke, restrained palette, dropdown shadow
scrolling).

**Decision**: Override the restrained doctrine. Adopt a "saturated
woodblock + watercolor scene" direction. Tokens deepened (`--av-crimson
#A0001C`, new gold-leaf / pink / indigo / cinnabar / paper-pink
ranges). `RicePaperBackdrop` uses explicit `100vw × 100vh`, noise SVG
`stitchTiles="stitch"`, theme paints `body` + `#root` via scoped
selectors. New decorative layers: `SunDisk`, `DistantClouds`,
`BackgroundCalligraphy` (giant 龍 watermark), `CornerBranches`,
4-layer mountains. Kanji 6 desktop / 3 mobile; petals 18 desktop /
8 mobile. `Dragon` fully rebuilt as discrete illustrated SVG (head +
mane + 11 cream body segments with red underside banding + scales +
dorsal tufts, front+back legs with 3-toed gold claws, tail flame
tuft). `.av-scroll-panel` retired in favor of split outer/inner
pattern so the rolled gradient edges stay glued to the panel edge.

**Reasoning**: Reference imagery is dense and saturated; honoring
it means retiring "one crimson moment per region" and committing to
density. Audit: `progress/asian-vibrant-polish-audit.md`.

## 2026-05-24 — Self-healing loading screen replaces inline splash

**Context**: A poisoned `mheu_token_expiry = "Infinity"` in
localStorage threw a `RangeError` out of `migrateFromLocalStorage`,
stalled boot, and gave Stone no escape other than DevTools. The v1
splash had no time limit, no diagnostic, and no recovery action.

**Decision**: New `web/src/components/LoadingScreen.tsx` progresses
through four stages on a fixed time budget — 0-5s normal, 5-15s
"taking longer" message, 15-30s help card with Try again / Clear
cache & reload / Sign out & reload, 30s+ auto-clear cache + reload.
Loop protection via `sessionStorage.mheu_auto_recovered_at` (2-min
TTL) — second hit shows a final error state instead of re-firing.
Hardcoded brand-color hex fallbacks alongside every CSS var so the
splash renders even if `tokens.css` fails to load. Companion PART
1.5: `tokenStore.migrateFromLocalStorage` is now wrapped in nested
try/catch at every step; a pathological legacy value can no longer
escape the shim. Old inline JSX archived to
`web/src/archive/loading-screen-v1/`.

**Reasoning**: Belt-and-suspenders. Shim hardening prevents this
specific failure; the self-healing splash catches the entire class.
Stage 4 auto-clears cache (not signs out) because most stuck-boot
cases are client-state corruption and signing out is destructive.
Full reasoning in `loading-screen-self-healing.md`. Audit in
`progress/loading-screen-audit.md`.

## 2026-05-24 — Spotify tokens persist to Supabase, not localStorage

**Context**: Spotify OAuth tokens lived only in browser localStorage.
Signing in on a new browser or after clearing site data forced a full
re-link. The Spotify link followed the browser, not the user account.

**Decision**: New `public.spotify_tokens` table (per-user PK, self-only
RLS, updated_at trigger) is the source of truth. New
`services/spotify/tokenStore.ts` owns an in-memory cache + Supabase
persistence + one-time localStorage migration shim. Existing
`services/spotify/tokens.ts` is now a thin adapter preserving the
import surface for player.ts / polling.ts / session.ts / App.tsx.
Sign-out preserves the Supabase row; an explicit "Disconnect Spotify"
button in the profile dropdown is the only path to full unlink.
Migration shim copies legacy localStorage tokens into Supabase on
first boot after this ship, then clears local; TODO marks 2026-06-23
for removal.

**Reasoning**: Tying tokens to the Supabase user_id means the link
follows the account. Migration shim makes the rollout invisible for
Stone (already linked in his current browser). In-memory cache keeps
hot path the same speed as before. Full reasoning + lifecycle table in
`spotify-token-persistence.md`.

## 2026-05-24 — Theme system must be lock-safe

**Context**: A theme that throws during render previously locked the
entire app — once `profiles.theme_id` pointed at a broken theme, the
in-app theme switcher (inside the profile dropdown, which itself lives
inside the broken theme) became unreachable. Observed in production
with Asian Vibrant.

**Decision**: `ThemeProvider` wraps all theme-rendered content in a
`ThemeErrorBoundary`. On any throw the boundary swaps the active
theme to `DEFAULT_THEME_ID` for the session ONLY (no write to
`profiles.theme_id`), adds the failing id to a session-local
`blockedThemes` Set so the next hydration cannot undo the fallback,
and bumps a `resetCounter` so the boundary remounts clean.

**Reasoning**: One boundary at the provider level covers every
theme surface (shell + all 11 components + decorations) with no
per-theme glue. User preference is preserved — they keep their
chosen theme as soon as the underlying bug is fixed. The
`[theme] '<id>' threw during render` console line turns a "site
broken" report into a one-grep debugging session. Full reasoning +
hard rules in `theme-lock-safety.md`.

## 2026-05-23 — Status note: desktop retired into legacy/desktop/

The Electron desktop was moved to `legacy/desktop/` in commits
`dfda553` + `31d6cc4` before the branch consolidation, but the
move was never logged. Active product is the MHEU web app at
`/web`. See `desktop-retirement.md` for full implications.

## 2026-05-23 — Social feed avatar + reveal_action rules

**Context**: T4 split the U-tab feed into focused components. Two
ambiguous-on-first-read choices needed locking in: (1) where to read
avatars from (`profiles.avatar_url` vs `users.avatar_url`), (2) where to
enforce the `reveal_action` source-line visibility rule.

**Decision**:
- Avatar source is **always** `profiles.avatar_url`. The `public.users`
  table maps `spotify_user_id ↔ id` and does NOT carry avatar. Fall back
  to a colored letter circle (first char of username, background tinted
  by `accent_color`).
- `reveal_action` visibility is enforced **server-side** in
  `web/api/scores.ts:handleEvents`: `source_action` is set to null
  unless `isOwnEvent && (visibility_override ?? userVisibility)`. The
  client cannot widen this. Client re-asserts the same condition in
  `web/src/features/feed/eventCopy.ts` purely as defense in depth, with
  a doc-block at the top so a future change cannot silently widen
  rendering.
- Per-row accent colors come from `event.accent_color` (other users'
  hex from `profiles`), NOT from CSS variables. CSS `var(--accent-color)`
  is only used as a fallback when a row's accent_color is null.

**Reasoning**: Single avatar source = no schema ambiguity. Server-side
enforcement = no way for a client bug to leak source lines. Per-row hex
= rows paint their owner's color correctly regardless of who's viewing,
which is the whole point of having per-user accents on a social feed.

## 2026-05-22 — Tab-audio AnalyserNode is the single audio source

**Context**: M-tab needs Butterchurn reactivity, gear-icon signal meter, and a new T3 waveform progress bar — all from the same "currently playing" audio. Spotify's `/v1/audio-analysis` and `/v1/audio-features` have been 403'ing for most clients since late 2024.
**Decision**: One MediaStream (tab or system loopback) → one AnalyserNode → three consumers (Butterchurn, signal meter, `useAudioSource()` for T3). Spotify analysis client archived. Synthetic music-data pipeline deleted.
**Reasoning**: Real audio beats fake audio. One source means no drift between consumers. See `audio-source-routing.md` for the option matrix and trade-offs.

## 2026-05-22 — Consolidate to single `main` branch

**Context**: Four divergent branches (`Desktop`, `web-app`, `refactor/consolidate`, `claude/lucid-payne-2538da`) all carried partial work; Desktop was newest with all live features. Branch sprawl was confusing for deploys and rebasing.
**Decision**: Force-push Desktop state to `main`, delete the other three remotes, set `main` as default on GitHub. Single source of truth.
**Reasoning**: Desktop diffed +1627/-11522 vs web-app — clearly held all latest work. No PRs were open against the dead branches. History on `Desktop` is preserved as the new `main`.

## 2026-05-22 — Supabase keepalive folded into existing daily cron

**Context**: Supabase free tier pauses after 7 days idle. Need a reliable daily ping. Standalone `/api/keepalive.ts` cron would bring function count to 13 and break the Hobby tier 12-function limit.
**Decision**: Two-tier keepalive — (1) client-side ping from `App.tsx` on every visit, (2) server-side ping embedded in `api/cron/recompute.ts` (already runs daily). New `public.keepalive` table with permissive RLS holds the heartbeat row.
**Reasoning**: Zero new functions, redundant coverage (client + cron), heartbeat is auditable in Supabase. See `supabase-keepalive.md`.

## 2026-05-22 — Submodule gitlink removal

**Context**: Repo root carried a gitlink `160000 e4857af... Visual` with no `.gitmodules` file (legacy nested clone from session 17). Vercel deploys failed in 2 seconds with "Failed to fetch one or more git submodules".
**Decision**: `git rm --cached Visual` to drop the gitlink; add `/Visual/` to `.gitignore` so the local folder stays on disk but is no longer tracked. No .gitmodules entry needed to remove.
**Reasoning**: The nested clone is the same repo (https://github.com/Rlizeify/Visual.git) — its history is already in our main history. Preserving the folder locally honors the archive-don't-delete rule while unblocking Vercel.

## 2026-05-08 — Admin data console architecture

**Context**: `/admin` needs to view + edit every user-related table, reset passwords, manage the leaderboard, and never leak the service-role key to the browser.
**Decision**: All writes go through `web/api/admin/*` Vercel functions that validate the caller's Supabase JWT, check `profiles.is_admin`, and write through a service-role client. Every write inserts a row into a new `audit_log` table with before/after JSON. `force_set_password` is super-admin-only (gated by hardcoded `SUPER_ADMIN_EMAIL`) and never logs the password value. Leaderboard PUT is full replace. Migration 7 also adds `profiles.username` to support the Users tab. See `admin-data-console.md` for full file layout, audit-log semantics, and open follow-ups.

## 2026-05-08 — Admin role + first-admin bootstrap

**Context**: `/admin` console needs role-based access. First admin (CB) must be seeded without giving the client any privilege-escalation primitive.
**Decision**: `profiles.is_admin` column + `is_admin(uuid)` SECURITY DEFINER helper used in additive RLS policies + `bootstrap_admin(email)` function exposed only to `service_role` (called once via the Supabase SQL editor). Brute-force protection is currently a client-side localStorage counter; flagged as a stopgap. See `admin-bootstrap.md` for how to seed and the open follow-up on real rate limiting.

## 2026-05-08 — OAuth token encryption strategy

**Context**: Life Score feature requires storing OAuth tokens for multiple providers (Spotify, Discord, YouTube, MyNetDiary, Apple).
**Decision**: Use pgcrypto with PGP symmetric encryption (`pgp_sym_encrypt`/`pgp_sym_decrypt`).
**Reasoning**: Works on all Supabase plans (including free), simple two-function API, no external dependencies. Encryption key stored in Vault (prod) or env var (dev). See `oauth-token-storage.md` for full analysis.

## 2026-05-08 — Reactivity architecture for Tizen TV + Spotify

**Context**: Need true audio reactivity on Samsung Tizen TV browser with Spotify source and minimal user setup.
**Decision**: Path B — Desktop host captures system audio via WASAPI loopback, runs FFT, broadcasts bands over WebSocket to LAN clients.
**Reasoning**: Path A (pure web) killed by Spotify DRM blocking AnalyserNode access. Path C (cloud relay) too expensive at 60Hz and adds latency. Path B gives <50ms latency, zero ongoing cost, and one-install setup. See `reactivity-architecture.md` for full analysis.

## 2026-04-04 — Initialize infrastructure file system

**Context**: No CLAUDE.md, memory, agent, or soul files existed.
**Decision**: Created full directory-based memory system under `.claude/memory/` with six subdirectories.
**Reasoning**: Directory-based structure scales better than flat files. Separation of concerns (decisions, patterns, context, progress, roadmap) prevents any single file from becoming unwieldy.

## 2026-12-06 — Signal colors pair with the accent
Owner wants color to carry meaning: each accent gets a positive/negative
pair, meaning-first (warnings always warm) rather than a strict triad; user
can override either. Site-wide via --success/--danger. Gym "done" state is
device-only (phone at the gym is what matters; no history kept).

## 2026-12-29 — Two display fonts, one rule
Hitmarker sat next to Plex with no rule for which text got which. Now
headings, labels, buttons, tabs, lift names and big numbers use
`--font-display`; the rest is Plex. Gothic is the owner's default. Case and
tracking are tokens, because blackletter is unreadable in spaced capitals.
