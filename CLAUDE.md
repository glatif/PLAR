# PLAR Platform Project

AI-assisted efficiency platform for Thompson Rivers University Open Learning's PLAR Competency-based Portfolio process.

## Where things are

- `Resources/project-email.md`: the stakeholder email that defines the two projects. Project #1 is assessment (top priority); Project #2 is advisor feedback (next priority).
- `Resources/General/`: the original stakeholder documents. They are confidential and include student material.
- `Resources/docs/index.md`: **start here.** The project documentation, with source citations.
- `Resources/docs/project-context.md`: working notes, decisions, status and next steps. Keep this up to date instead of using account-level memory.
- `Resources/docs/stakeholder-questions.md`: open questions for the stakeholders.

## The app

- Code lives in `web/` (Next.js 16 App Router with Cache Components, TypeScript, Tailwind v4). See `web/README.md`.
- Commands (run in `web/`): `npm run dev`, `npm run lint`, `npm run typecheck`, `npm run build`. The desktop preview config is `.claude/launch.json` (port 3100).
- This Next.js version has breaking changes: read `web/node_modules/next/dist/docs/` before using an unfamiliar API, and read `params` inside `<Suspense>`.
- Milestones and the architecture decision log: `Resources/docs/16-implementation-plan.md`.
- Database: `supabase/` (migrations, seed, pgTAP tests). Every table has row-level security on, and each new table gets a pgTAP test per role.
- **PLAR has its own Supabase** on the OVH project server (decision 2026-11-19: each project gets its own): `/opt/projects/plar-api`, gateway `127.0.0.1:9007`, public at `https://plar-api.airl.ca` (HTTPS since 2026-11-19). The web app and live site use it. Run it from `server/plar-api.sh` (`deploy`, `publish`, `migrate`, `seed`, `test`, `status`, `backup-install`). Never `hz rm` or `hz deploy` it (rm deletes the database). The older cloud project `plar-dev` (ref `dxnurogvpdxtbaocallr`) is kept as a fallback with the same migrations.
- `harness/` tests it: `npm run check` (signs in as every demo account; targets the server by default, `check:dev` for the cloud project).
- **The full flow** (stages, access, AI features, pages): `Resources/docs/19-full-flow-plan.md`. `supabase/seed.sql` and `harness/src/expected.ts` are **generated** by `supabase/seed/build_seed.py` (edit that, never the output). The case study is `case-study/` (`README.md` lists the gaps planted for AI to find). Program course lists come from `supabase/seed/catalog.json` (TRU's public pages, to be reviewed), which `build_seed.py` also writes to `supabase/seed/catalog.sql`. The advisor uploads the student's Degree Works audit at the credit-room check (`/api/degree-works`); files open in the browser through `components/flow/file-viewer.tsx`.
- **Requests and program advisors**: students ask at `/request` (public, `web/src/app/request/`); the request goes to the advisor for their program (`program_advisors`, set on Admin → Programs & advisors), who accepts it from the caseload to create the account and case. Functions in `supabase/migrations/20261209100000_plar_requests.sql`.
- **Admin → Testing** (`/workspace/admin/testing`): case-study downloads (`web/test-files/`, copied from `case-study/files` by `npm run docs`), and snapshot / erase / load of demo cases (`case_snapshots`, `web/src/app/workspace/testing-actions.ts`). Demo cases only. Reset Alex there instead of reseeding.
- **Admin → Interview lab** (`/workspace/admin/interview`): a resume is read (masked) and a two-minute Gemini Live video call follows (recorded in the browser, then graded with the video by `gemini-4-hydrogen` at minimal thinking), with a one-use token whose model, voice and instructions are locked (`web/src/lib/interview-lab/plan.ts`, `components/flow/interview-lab.tsx`). `harness`: `npm run interview-lab` tests it with a fake microphone (a few cents; run only when needed).
- `harness/`: `npm run pages` opens every page of every role on desktop and phone; `npm run walk` drives the case study end to end with real AI calls (needs Alex at the start: Admin → Testing → Start again; it changes Alex's case; `--until 5` stops after the portfolio). Both use Chrome and `PLAR_APP_URL` (default localhost:3100).
- To try database changes away from live: a second copy of `server/plar-api` on the server in `~/plar-dev` (compose project `plar-dev`, no public address), then `PLAR_DB=plar-dev-db server/plar-api.sh migrate|seed|test`, and an SSH tunnel. Remove it afterwards.
- AI code: `web/src/lib/ai/` (`features.ts` per feature, `mask.ts`, `openrouter.ts`). Model and switches live in `ai_settings`, changed by an admin in the app.
- Demo accounts (synthetic, one per role) are listed in `harness/DEMO-ACCOUNTS.md`. Keep `harness/src/fixtures.ts` in step with `supabase/seed.sql`.
- The web app uses the publishable key only (on the server stack that's the anon key). Secret or service keys never go in `web/` or in git. Admin actions (people, roles, passwords) are security-definer database functions that check the admin role, so they need no secret key.
- **Verification lab** (`/verify`, `/testing`, dev only): see `Resources/docs/17-identity-verification.md`. Captures: live, the private `verification` bucket in PLAR's Supabase, encrypted (AES-256-GCM, key on the server only) and shown on `/testing` only after unlocking with the password; in development, `web/.verification-data/` (git-ignored, never committed). `npm test` runs the detection tests; `npm run dev:phone` serves HTTPS for phone testing. The lab AI check uses OpenRouter (key in `web/.env.local` only), approved for the lab only.
- Synthetic data only in code, seeds and tests.

## Working rules

- Cite a source ID (see `Resources/docs/00-sources.md`) for every fact added to the docs. Keep facts, assumptions and proposals separate.
- Do not record the per-step effort estimates from the sources, or the readiness-questionnaire credential.
- Treat AI scoring and AI-conducted interviews as **unconfirmed** until the stakeholders answer Q-SCOPE-2 and Q-INT-1.
- Do not send real student content to external services without approval.
- Store project notes and memory in this folder, not in account-level memory.
- Don't name or commit to an LLM provider. Any AI service must guarantee our data is not used to train its models (`Resources/docs/15-technical-approach.md` §3.3). Exceptions: the verification lab's AI check (2026-11-11), the flow's AI help through OpenRouter, `google/gemini-4-hydrogen` by default (2026-11-24), and the admin interview lab on the Gemini API, `gemini-3.8-live` and `gemini-4-hydrogen` (2026-11-26; paid tier only, key in `web/.env.local`). All **synthetic data only**. AI rating help stays off until Q-SCOPE-2 is answered.
- Interviews: the built-in interview room is preferred; Zoom is the fallback. ID verification is AI-assisted, with a person deciding.
- Apply the design system to all UI and all generated documents (PDFs, reports, proposals). The source of truth is `Resources/docs/design-system.html` (Geist + Lora, tangerine accent, outline + filled icons); `14-design-system.md` is the older teal write-up and still needs updating.
- **Shareable documents** (the features doc, the design system, every PDF, proposal or email for the supervisor or stakeholders) must **not** contain question IDs (Q-…), source IDs (P1-…, P2-…), or references and links to the local `.md` files. Those are for our local reference only. Refer to department materials by their real titles instead.
