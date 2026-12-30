# Active Context

**Last updated**: 2026-12-30 (/gym Today cleanup)

Everything is on `main` and live. No branch or migration is half done.

## Good to know

- **`/ftc` is a sample** for the owner to show around. Real enrollment needs its
  own domain and backend; don't wire one up here.
- **Gym data is one person's.** The 4:08 AM brief and claude.ai chat call the
  same `coach` functions as the page: keep names, arguments and columns; add,
  don't rename.
- **Day's lifts**: `fn_session_lifts` (which, and why) → `fn_workout_for`
  (targets, `call_kind`) → `gym_today` / `gym_day`. "Last time" is always
  `fn_last_session`; never query sets for it directly.
- **After a coach change**: run `web/supabase/coach_schema.query.sql`, save the
  result as `coach_schema.sql`. No personal rows or wording: the repo is public.
- **New session label** in the program: add it to `DAYS` in
  `features/gym/lib/muscleGuy.ts`, or the figure uses default poses.
- **Song 2FA** (`app/songUnlock.ts`) works but no route uses it.

## Checked with recorded data, not live

Gym, ranks and PR flow in Chromium at 320-1280 px in both fonts. Real iPhone
Safari is the owner's first look. Open items: `progress/blockers.md`.
