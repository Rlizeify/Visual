# Obsession: architecture

Hidden, per-user self-discipline pages: meditations, training, lifts, amor,
settings. Shipped 2026-05-25; this is how it works now (2026-12-29).

- **Way in**: `useObsessionEgg()` in the shell listens for the word typed
  outside form fields, no modifier keys, under 3 s between keys, signed in
  only. No link, tile, hint, sitemap or robots entry anywhere.
- **Bundle**: its own lazy chunk with a neutral name (`h-*.js`, `vite.config.ts`).
- **Look**: always red, always Hitmarker. It sets `--font` and pins
  `.accent-red` on its own root and never touches the user's picks.
- **Data**: `obsession_*` tables, RLS `auth.uid() = user_id` for read and
  write. The quote pool is read-only to users. No admin view, no service role:
  nobody else should see someone's meditations.
- **Timer**: elapsed time comes from `started_at`, never from counting ticks.
  Background tabs throttle timers, and the cap has to be honest.
- **Export**: Blob downloads, no extra dependency.
- **Manifesto**: `web/public/manifesto.md`, so the owner can edit the text
  without touching code.
