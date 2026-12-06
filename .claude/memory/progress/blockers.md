# Blockers

<!-- Format: -->
<!-- ## Blocker Title -->
<!-- **Since**: Date -->
<!-- **Waiting on**: What/who -->
<!-- **Impact**: What's blocked -->

## Database + Vercel CLI access for the refactor's DB steps
**Since**: 2026-11-03
**Waiting on**: Owner — authenticate the Supabase MCP (`/mcp`) and `npx vercel login`
**Impact**: Migrations 20261103000001/2/3 unapplied; 9 dead env vars still in
Vercel; no cron-200, logs or advisors checks; signed-in test:responsive skipped.

## Fund/Casino schema drop not applied
**Since**: 2026-12-05
**Waiting on**: Owner approval of `apply_migration` for `20261205000001_drop_fund_casino.sql`
**Impact**: 10 Fund/Casino tables + 9 functions still in the DB (unused by code). Backup done.

## Vercel CLI logged out
**Since**: 2026-12-05
**Waiting on**: Owner — `npx vercel login` (device code)
**Impact**: no `vercel env ls/rm`, no manual `vercel --prod`; Git push still deploys.
