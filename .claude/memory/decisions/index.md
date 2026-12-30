# Decision Log

<!-- Newest first. Format: -->
<!-- ## YYYY-MM-DD — Decision Title -->
<!-- **Context**: Why this came up -->
<!-- **Decision**: What was decided -->
<!-- **Reasoning**: Why this choice over alternatives -->

## 2026-12-29 — One font for the whole site
**Context**: Two fonts plus a plain one, split by kind of text, kept drifting
apart however carefully it was listed.
**Decision**: One `--font`, set once on `body`; the reader picks which.
`styles.test.ts` fails the build if anything else sets a font.
**Reasoning**: A rule that needs remembering will be broken; an inherited
default can't be. Blackletter in small text is the cost, and the owner chose it.

## 2026-12-29 — SQL says which rule, the page never reads the sentence
**Decision**: `fn_workout_for` returns `call_kind` + `call_note` next to the
readable `call`. The page switches on the kind.
**Reasoning**: Twice, new wording in SQL silently broke the page's text match.

## 2026-12-29 — Snapshot the coach schema, keep its data out
**Decision**: `coach_schema.sql` is generated from the live database. Old
MCP-only migrations stay in `supabase_migrations.schema_migrations`.
**Reasoning**: They hold personal rows and the repo is public. A generated file
can't drift the way hand-copied migrations did.

## 2026-12-06 — Signal colors pair with the accent
Owner wants color to carry meaning: each accent gets a positive/negative
pair, meaning-first (warnings always warm) rather than a strict triad; user
can override either. Site-wide via --success/--danger. Gym "done" state is
device-only (phone at the gym is what matters; no history kept).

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
preserved with an inline comment to prevent regression.

## 2026-05-25 — Obsession is hidden, per-user, self-contained
Opened only by typing its name; own chunk, own red tokens, 11 `obsession_*`
tables with self-only RLS. Detail: `obsession-architecture.md`.

## 2026-05-25 — Pre-authorize .md edits via project settings

**Context**: Permission prompts for memory file updates interrupt
long sessions. Stone wanted .md edits auto-approved.

**Decision**: Created `.claude/settings.json` with allow-list for
`Edit(.claude/)`, `Write(.claude/)`, and root markdown files. Project-
level config (committed), applies to all sessions.

**Reasoning**: Markdown is low-risk, high-frequency, reversible via
git. Code changes still require normal prompts. Prefix matching only
(no `*.md` glob), so only .claude/ and root docs are covered. See
`patterns/permissions-config.md`.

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

## 2026-05-23 — Status note: desktop retired into legacy/desktop/

The Electron desktop was moved to `legacy/desktop/` in commits
`dfda553` + `31d6cc4` before the branch consolidation, but the
move was never logged. Active product is the MHEU web app at
`/web`. See `desktop-retirement.md` for full implications.

## 2026-05-22 — Tab-audio AnalyserNode is the single audio source

**Context**: M-tab needs Butterchurn reactivity, gear-icon signal meter, and a new T3 waveform progress bar — all from the same "currently playing" audio. Spotify's `/v1/audio-analysis` and `/v1/audio-features` have been 403'ing for most clients since late 2024.
**Decision**: One MediaStream (tab or system loopback) → one AnalyserNode → three consumers (Butterchurn, signal meter, `useAudioSource()` for T3). Spotify analysis client archived. Synthetic music-data pipeline deleted.
**Reasoning**: Real audio beats fake audio. One source means no drift between consumers. See `audio-source-routing.md` for the option matrix and trade-offs.

## 2026-05-22 — Consolidate to single `main` branch

**Context**: Four divergent branches (`Desktop`, `web-app`, `refactor/consolidate`, `claude/lucid-payne-2538da`) all carried partial work; Desktop was newest with all live features. Branch sprawl was confusing for deploys and rebasing.
**Decision**: Force-push Desktop state to `main`, delete the other three remotes, set `main` as default on GitHub. Single source of truth.
**Reasoning**: Desktop diffed +1627/-11522 vs web-app — clearly held all latest work. No PRs were open against the dead branches. History on `Desktop` is preserved as the new `main`.

## 2026-05-08 — Admin data console architecture

**Context**: `/admin` needs to view + edit every user-related table, reset passwords, manage the leaderboard, and never leak the service-role key to the browser.
**Decision**: All writes go through `web/api/admin/*` Vercel functions that validate the caller's Supabase JWT, check `profiles.is_admin`, and write through a service-role client. Every write inserts a row into a new `audit_log` table with before/after JSON. `force_set_password` is super-admin-only (gated by hardcoded `SUPER_ADMIN_EMAIL`) and never logs the password value. Leaderboard PUT is full replace. Migration 7 also adds `profiles.username` to support the Users tab.

## 2026-05-08 — Admin role + first-admin bootstrap

**Context**: `/admin` console needs role-based access. First admin (CB) must be seeded without giving the client any privilege-escalation primitive.
**Decision**: `profiles.is_admin` column + `is_admin(uuid)` SECURITY DEFINER helper used in additive RLS policies + `bootstrap_admin(email)` function exposed only to `service_role` (called once via the Supabase SQL editor). Brute-force protection is currently a client-side localStorage counter; flagged as a stopgap. See `admin-bootstrap.md` for how to seed and the open follow-up on real rate limiting.

## 2026-04-04 — Initialize infrastructure file system

**Context**: No CLAUDE.md, memory, agent, or soul files existed.
**Decision**: Created full directory-based memory system under `.claude/memory/` with six subdirectories.
**Reasoning**: Directory-based structure scales better than flat files. Separation of concerns (decisions, patterns, context, progress, roadmap) prevents any single file from becoming unwieldy.
