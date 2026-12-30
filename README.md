# MHEU

The web app behind [mheu.lol](https://mheu.lol): a Spotify-linked music
visualizer, an SPX options what-if tool, and a private gym coach dashboard.

React 18, TypeScript, Vite, Vercel functions, Supabase. The code is in `web/`.
`legacy/desktop/` is the retired Electron app it grew out of.

## Run it

```bash
cd web
npm install
npm run dev            # needs VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in web/.env
npm test               # unit tests and style rules
npm run build          # types + tests + bundle: what CI and Vercel run
npm run test:responsive
```

## Deploy

Push to `main`. Vercel builds it, and a failing check stops the deploy.

| Vercel variable | For |
|---|---|
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | API routes |
| `CRON_SECRET` | scheduled jobs; without it they refuse to run |
| `SUPER_ADMIN_EMAILS` | who may grant admin and set passwords (optional) |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | the page itself |

`GET /api/health` says which of the server ones are set.

## Database

Migrations are in `web/supabase/migrations/`. The gym data lives in its own
locked `coach` schema; `web/supabase/coach_schema.sql` is a snapshot of it,
structure only. This repo is public, so no personal rows or wording go in it.

How the code is laid out, and the rules for changing it: [CLAUDE.md](CLAUDE.md).
