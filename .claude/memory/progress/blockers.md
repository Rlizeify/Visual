# Blockers and open items

<!-- What / since / waiting on. Delete an entry when it is done. -->

## Waiting on the owner

- **Rotate the Vercel protection-bypass secret** (2026-05-10). It is in git
  history and the repo is public. Vercel → project → Deployment Protection.
- **Unused database objects** (2026-11-03): `users`, `accent_color_palette`,
  `app_settings`, `wiki_entries`, `profiles.theme_id`. Nothing reads them.
  `20261103000003_accent_enum.sql` covers three. Back up, then drop, on his yes.
- **`legacy/desktop/`** (11 MB, retired). Delete on his yes.
- **Leaked-password protection** is off in Supabase Auth (needs a paid plan).
- **Test account** `e2e-gym-…@example.test` still exists: Admin → Users → Delete.
- **Dead Vercel variables** (2026-11-03): `TICKETMASTER_API_KEY`, `DISCORD_*`,
  `MYNETDIARY_ENCRYPTION_KEY`, `STRAVA_*`, server `SPOTIFY_CLIENT_ID`,
  `JWT_SECRET`. No code reads them.

## Not verified live

- Reset-password email end to end; `/reset-password` must be allowed under
  Supabase → Auth → Redirect URLs (`https://mheu.lol/**` covers it).
- Real iPhone Safari; signed-in `test:responsive` (needs the service key).
