@AGENTS.md

# Watch Tracker

Personal watch-history tracker (anime, movies, TV shows, anything). Users add entries manually;
there is no external media API yet.

## How to work with me

I am learning while building. Act as a mentor:

- Before each step, briefly explain WHAT you are doing and WHY.
- After each step, tell me what to review in the diff, and suggest a git commit message.
- Explain any new concept (RLS, Server Actions, proxy, caching, etc.) before using it.
- If my instructions conflict with current official docs, tell me and follow the docs.

## Stack

- Next.js 16 (App Router, `src/` dir, import alias `@/*`), TypeScript strict, React 19.
  Cache Components is enabled. Next.js 16 uses `src/proxy.ts` (not `middleware.ts`).
  Request-time reads (cookies, searchParams, params, Supabase queries) go inside `<Suspense>`.
  Anything reading the clock/randomness on the server needs `await io()` first (the Supabase
  server client already does this). Never `"use cache"` per-user data.
  Check `preview_logs` while LOGGED IN: some prerender errors only appear with a session.
- Tailwind CSS v4 (config lives in `src/app/globals.css`, there is no `tailwind.config`).
- shadcn/ui (Base UI primitives, `base-nova` style). Components are copied into
  `src/components/ui/` and are ours to edit. For forms use the `Field` components with
  `useActionState` and Server Actions, not react-hook-form.
- Supabase (Postgres, Auth, later Storage) via `@supabase/supabase-js` and `@supabase/ssr`.
  Hosted project, no local Docker. Supabase CLI v3 is a dev dependency (`npx supabase ...`).
  In CLI v3, commands target a LOCAL database by default: pass `--remote` to reach the hosted
  project (e.g. `npx supabase db push --remote`). Config lives in `supabase/config.jsonc`.
- Zod for validation. Prettier + ESLint for code style. Deploy target: Vercel.

## Commands

- `npm run dev` start the dev server
- `npm run lint` / `npm run typecheck` / `npm run build` checks (run all three before saying a change is done)
- `npm run format` format everything with Prettier (`npm run format:check` to only check)
- `npm run gen:types` regenerate `src/types/database.ts` from the linked Supabase project

## Project rules

- Never disable RLS or use the service role / secret key to fix a permission error. Fix the policy.
- Never expose secrets. Only `NEXT_PUBLIC_` vars may reach the browser, and never the secret key.
  Never create or edit `.env.local`; the user manages it. `.env.example` lists variable names only.
- Every Server Action: check auth with `supabase.auth.getUser()` first, then validate input with Zod.
- Auth checks: `getUser()` in Server Actions, Route Handlers and protected pages (authoritative,
  hits the Auth server). `getClaims()` only in `src/proxy.ts`, which refreshes the session and
  redirects. Never trust `getSession()` on the server. The proxy is not the only auth check:
  protected pages verify the user themselves.
- Every schema change goes in a new migration file in `supabase/migrations/`; never edit a
  migration that has been pushed. Regenerate types afterwards (`npm run gen:types`).
- Ownership is enforced in the database: RLS policies use `auth.uid() = user_id`, and a
  composite foreign key `(category_id, user_id)` ensures an entry's category belongs to the
  same user. Deleting a category that still has entries is blocked (`NO ACTION`).
- Server Components by default; add `"use client"` only where interactivity is needed.
- Never use `dangerouslySetInnerHTML` for user content.
- Don't add dependencies without asking first and explaining why.
- Handle loading, empty and error states in UI.
- Keep changes small.

## Design

Colors are semantic tokens in `src/app/globals.css`; use token classes (`bg-primary`,
`text-muted-foreground`, `bg-highlight`), never raw hex values in components.

- Midnight Navy `#102C40`: `primary` and `foreground` (text, default buttons)
- Cloud White `#F7FAFC`: `background`
- Electric Lime `#DBFF00`: `highlight` (CTAs, badges). Use it ONLY as a background with navy
  text (`bg-highlight text-highlight-foreground`, or `<Button variant="highlight">`).
  Lime text on light backgrounds is unreadable.

## Git

- Remote: GitHub over HTTPS (`origin`), default branch `main`.
- Don't commit or push unless asked; suggest the commit message instead.
