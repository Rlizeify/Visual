# Audit, 2026-12-29

Whole codebase: front end, API, database, docs. Earlier audits (2026-10-31,
2026-11-03) are in git history.

## What was fragile, and what it is now

| Was | Now |
|---|---|
| Three font families and per-page lists of what used which | One inherited `--font`. A test fails the build if any other file sets one |
| A failed profile load signed people out or hung | Says so after ~9 s and keeps retrying; storage is never cleared |
| Admin on its own inline styles | The site's classes and the one `Sheet` |
| Every API handler had its own error handling; some leaked causes | `_http.ts` `run()`; outages are 500s and never count toward a lockout |
| Plain admins could delete admins; cron ran unauthenticated without a secret | Refused, both tested |
| Each gym tab fetched alone and hid refresh errors | One cache (`useGym.tsx`); changes mark what they touch |
| The page read the coach's sentences to know what a lift's target meant | `call_kind` from SQL |
| "Last time", estimated max and pain rules written 3-5 times in SQL | One function each (coach_028) |
| The live `coach` schema existed only in the database | `web/supabase/coach_schema.sql`, rebuilt from scratch in a test Postgres |
| Style rules by convention | `styles.test.ts`: fonts, case, colors, unknown variables, CSP hash |
| ~11,000 lines of notes about features that no longer exist | Deleted (git history) |

## Checks

Unit tests; every page at 320, 390 and 1280 px in both fonts with recorded data
(one font, no overflow, no errors); coach targets compared before and after
over 18 days. Not checked: a real iPhone, a live reset-password email.

Open items: `.claude/memory/progress/blockers.md`.

## Contrast (WCAG 2.1, script-checked)
| Foreground | surface-0 | surface-1 | surface-2 | surface-3 | AA |
|---|---|---|---|---|---|
| `--text-primary` #eef0f3 | 17.73 | 17.02 | 16.01 | 14.64 | pass |
| `--text-secondary` #a9aeb7 | 9.09 | 8.72 | 8.20 | 7.50 | pass |
| `--text-muted` #858a94 | 5.84 | 5.61 | 5.27 | 4.82 | pass |
| `--danger` = `--neg` (a signal color, below) | — | — | — | — | pass |
| `--warning` #f5b544 | 11.16 | 10.71 | 10.07 | 9.21 | pass |
| `--success` = `--pos` (a signal color, below) | — | — | — | — | pass |
| `--signal-green` #3ddc84 | 11.35 | 10.89 | 10.24 | 9.37 | pass |
| `--signal-gold` #ffd84d | 14.64 | 14.05 | 13.21 | 12.08 | pass |
| `--signal-amber` #ffa630 | 10.36 | 9.95 | 9.36 | 8.55 | pass |
| `--signal-orange` #ff7a3d | 7.81 | 7.50 | 7.05 | 6.45 | pass |
| `--signal-coral` #ff6b8a | 7.44 | 7.15 | 6.72 | 6.15 | pass |
| `--signal-sky` #4cc3ff | 10.18 | 9.77 | 9.19 | 8.40 | pass |
| `--accent-text` red #ff3842 | 5.68 | 5.46 | 5.13 | 4.69 | pass |
| `--accent-text` teal #00dcc8 | 11.64 | 11.17 | 10.51 | 9.61 | pass |
| `--accent-text` purple #b877f9 | 6.79 | 6.52 | 6.13 | 5.61 | pass |
| `--accent-text` green #00ff5e | 14.91 | 14.31 | 13.46 | 12.31 | pass |
| `--skill-text` #5eead4 (/gym calisthenics) | 13.69 | 13.14 | 12.35 | 11.30 | pass |
| `--skill` #0f766e (fills/lines only, 3:1 UI) | 3.70 | 3.55 | 3.34 | 3.05 | pass (non-text) |

| Fill | `--accent-fill` / `--accent-on-fill` | Ratio |
|---|---|---|
| red | #d60009 / #ffffff | 5.44 pass |
| teal | #00dcc8 / #060608 | 11.64 pass |
| purple | #8b3fd6 / #ffffff | 5.56 pass |
| green | #00ff5e / #060608 | 14.91 pass |
White on raw `#FF000A` is 4.00 (fails AA normal text) — hence `--red-600` fills.

| Signal fill (`--on-signal` text) | fill / text | Ratio |
|---|---|---|
| green | #3ddc84 / #060608 | 11.35 pass |
| gold | #ffd84d / #060608 | 14.64 pass |
| amber | #ffa630 / #060608 | 10.36 pass |
| orange | #ff7a3d / #060608 | 7.81 pass |
| coral | #ff6b8a / #060608 | 7.44 pass |
| sky | #4cc3ff / #060608 | 10.18 pass |
Signal pair defaults (2026-12-06): red → green / amber, teal → gold / coral, purple → green / orange; users can pin either (profiles.signal_pos / signal_neg).
