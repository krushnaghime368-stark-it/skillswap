# SkillSwap

## Project layout

- `frontend/` contains the React, TypeScript, and Vite application.
- `backend/` contains the JavaScript API handlers, shared server helpers, and Supabase migrations.
- `api/` contains small Vercel entry points that forward requests to `backend/api/`. Vercel discovers serverless functions from this root-level directory.

## Commands

Run these from the repository root:

- `npm run dev` starts the frontend.
- `npm run build` type-checks and builds the frontend.
- `npm run lint` lints the source folders.
- `npm run preview` previews the production frontend build.
- `npm start` starts the Express API server on `0.0.0.0:$PORT`.

## Deployment

Use the `skillswap-main` project directory as the root for both Render and
Vercel when it is a subdirectory of the connected repository.

- Render Web Service build command: `npm install`
- Render Web Service start command: `npm start`
- Use Node.js 22.14.0 or newer (required by the Daily JavaScript SDK).
- Set `FRONTEND_URL` to the exact Vercel frontend origin when deployed (no
  path or wildcard). `http://localhost:5173` is always allowed for local
  development. The legacy `FRONTEND_ORIGIN` variable is also accepted, with
  comma-separated origins supported. Set `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
  `SUPABASE_SERVICE_ROLE_KEY`, `GROQ_API_KEY`, `DAILY_API_KEY`, and
  `DAILY_DOMAIN=skill-swap99.daily.co` in Render's environment. `GROQ_MODEL`
  is optional; `PORT` is assigned by Render.
- In Vercel, set `VITE_API_URL` to the Render service origin without a
  trailing slash, plus `VITE_SUPABASE_URL` and either
  `VITE_SUPABASE_ANON_KEY` or `VITE_SUPABASE_PUBLISHABLE_KEY`.
- Never set service-role or Groq secrets as Vercel `VITE_` variables. The
  frontend build only exposes `VITE_` variables.

Daily calls use the backend-only `DAILY_API_KEY` to create private rooms and
short-lived participant tokens. The frontend sends only a session ID and the
authenticated Supabase access token; it never receives the Daily API key.

The Express server adapts the existing `backend/api/` handlers. It does not
register `db-wake.js` as an HTTP endpoint. The deployed handler queries and
the checked-in migrations currently use incompatible database schemas; see
[the compatibility report](./backend/supabase/COMPATIBILITY.md) before
enabling data-backed features in production.

The frontend reads its public Supabase settings from `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (or `VITE_SUPABASE_PUBLISHABLE_KEY`). Backend-only secrets belong in server environment variables and must not use a `VITE_` prefix.

Account registration and security-question password recovery also require `SUPABASE_SERVICE_ROLE_KEY` as a server-only environment variable in the local backend and Render. Do not add it to Vercel frontend variables. Apply `backend/supabase/migrations/009_security_question_recovery.sql` after the existing migrations. Supabase Auth continues to manage and hash passwords; recovery answers are stored only as bcrypt hashes in a private table. Recovery is limited to five failed attempts per account every 15 minutes.

The floating website chatbot uses Groq. Set `GROQ_API_KEY` in the local backend environment and Render, not in Vercel frontend variables. During local development, the Vite server provides the `/api/assistant` route and checks the Supabase session before making a request. Optionally set `GROQ_MODEL`; it defaults to `openai/gpt-oss-20b`. Never expose this key through a `VITE_` variable or commit it. See `.env.example` for the variable names.

Apply `backend/supabase/migrations/004_learning_resources.sql`, `005_exchange_learning_materials.sql`, and `006_session_booking_start_now.sql` after the existing migrations. Migration 005 reuses the existing private `learning-materials` bucket, caps files at 25 MB, and scopes table and Storage access to participants of accepted exchanges. It does not create a learning materials bucket. Migration 004 continues to provide the existing private message attachment setup. If the earlier session-based learning resource table already contains uploads, migration 005 stops safely; re-upload those files through the exchange materials page before applying it. Migration 006 adds the instant-session kind, active-session uniqueness, and accepted-exchange session RLS.

### Demo accounts and sample workspace data

To create 12 confirmed demo Auth accounts and seed their profiles, skills, exchanges, accepted-exchange conversations, and sample sessions, create a local `.env.seed.local` file with `SUPABASE_SERVICE_ROLE_KEY=<server-only key>`. The script uses `VITE_SUPABASE_URL` from `.env`; optionally set `SUPABASE_URL` in `.env.seed.local` to override it. Then run `npm run seed:demo`. It prints each email, generated password, and Auth user UUID, and stores a private local copy in `.demo-accounts.local.json`. Both files are gitignored. Never put the service-role key in frontend code or commit it.
