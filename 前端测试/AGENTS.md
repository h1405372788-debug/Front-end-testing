# SHOTONE Agent Instructions

## Active project

The only active project in this repository is **SHOTONE**, located under `shotone/`.

- `shotone/index.html` — the finished 9-step customer/operator wizard.
- `shotone/server/` — the Node backend.
- `shotone/admin/` — the owner/operator admin console.
- `shotone/tests/` — Node test suite.
- `shotone/README.md` — runbook, API summary and known limits.
- `docs/superpowers/specs/2026-12-01-shotone-backend-design.md` — accepted backend design.
- `docs/superpowers/plans/2026-12-01-shotone-backend.md` — implementation plan.
- `memory-bank/` — the canonical seven-file memory bank for SHOTONE, with project-specific names.
- `memory.back/` — frozen raw snapshot. It is not the active knowledge source.

This migrated copy contains only SHOTONE. There are no Zhirun brand assets or unrelated legacy frontends in this directory; do not import assets from the parent workspace.

## Product summary

SHOTONE turns one product image into a 30-second product film through nine steps:

1. Upload
2. Quality check
3. White background
4. Three views
5. Product information
6. Style
7. Storyboard
8. Rendering
9. Result

A separate admin console covers overview, tasks, provider routes, prompts, workflows, alerts, backups, users, audit and settings.

## Non-negotiable scope

- Single machine, single process, single workspace.
- Roles: `owner` and `operator`. No public registration or multi-tenant behavior without explicit user approval.
- Current real capability: one optional OpenAI-compatible text route for copy and storyboard.
- White background, three views and video rendering are simulated. Never describe them as real AI output.
- Keep the demo self-contained and local. Never promote demo data to production.

## Commands

```bash
cd shotone
npm start                 # default backend/admin/frontend, port 4180
npm test                  # all backend and HTTP tests
node --check server/main.mjs
```

Default URLs:

- Frontend: `http://127.0.0.1:4180/`
- Admin: `http://127.0.0.1:4180/admin`

Use `SHOTONE_DATA_DIR` for isolated test/demo data. Never initialize demo review data inside a directory containing real API keys or production tasks.

## Security invariants

- Never request, print, commit or log a real API key, password, TOTP secret or webhook.
- API keys are encrypted with AES-256-GCM in SQLite. The master key is loaded from `SHOTONE_MASTER_KEY` or generated at `data/master.key`. Never include `master.key` in backups or Git.
- Passwords use scrypt. Session tokens are stored hashed. Cookie writes require CSRF and session checks.
- All authenticated mutation endpoints must validate CSRF unless they are login/setup endpoints.
- Uploads accept only JPEG, PNG or WebP after magic-byte validation. Reject SVG and path traversal.
- Prompt/user content is data, never system instruction. Preserve JSON output validation and avoid giving a model direct tool authority.
- High-risk prompt/workflow publishing requires explicit owner confirmation and audit. An automatic read-only reviewer is not implemented; flag this gap rather than claiming it exists.
- Do not expose the admin console via a public demo link. Network exposure requires explicit user approval and HTTPS/reverse-proxy hardening.

## Demo-mode boundary

- Demo access exists only when `SHOTONE_DEMO_ACCESS_TOKEN` is explicitly set and the service is not production.
- Demo endpoints are loopback-only and should create sessions from isolated demo data.
- `NODE_ENV=production` forcibly clears demo access even if the token was mistakenly provided. It removes `/demo/*`, `/api/auth/demo` and demo UI markers.
- Production/demo review is not a navigation feature. Never link demo frontend/backend from production pages.
- The user must remain the only person able to enter the admin console. Do not widen the bind address, add a public bypass, or share tokens without explicit instruction.
- Treat demo links/servers as ephemeral. Confirm the process is running before giving a URL.

## Architecture boundaries

- Runtime has zero third-party dependencies. Prefer Node built-ins (`node:http`, `node:sqlite`, `node:crypto`).
- Do not introduce Fastify, Express, ORMs, React, Tailwind or a CDN without user approval.
- Data flow is same-origin: frontend/static, `/api`, `/admin`, SQLite and local files.
- Background work uses the persisted `jobs` table and the in-process worker. Running tasks must keep the prompt/workflow version snapshot captured when they started.
- Provider failover: retry primary after 10s and 30s, then try backup, then mock fallback. Degrade routes and alert; do not silently claim a real result.
- Preserve migrations/schema in `server/lib/db.mjs`; add tests for schema changes.
- `data/`, `.env`, backups and demo databases are ignored. Never commit secrets or task assets.

## Frontend rules

- `shotone/index.html` is intentionally a single file with inline CSS/JS. Keep it executable offline; no external fonts, images or libraries.
- Preserve the 9-screen single state machine; do not split into multiple HTML files.
- Preserve responsive behavior from 320px to 1920px: no horizontal scrolling, no clipped controls, touch targets >=44px, inputs >=16px, safe-area handling.
- Preserve `prefers-reduced-motion`, focus-visible, semantic headings and ARIA live regions.
- Admin console is a separate vanilla HTML/CSS/JS app. Keep it responsive and use the existing SHOTONE design tokens.
- When changing login behavior, keep one-click demo access hidden outside demo mode and keep real owner/operator TOTP login intact.

## Testing and verification

For code changes:

1. Write or update a failing test before implementation when behavior changes.
2. Run the full `shotone/tests` suite.
3. Run `node --check` on changed `.mjs`/JS files.
4. For UI/API integration, verify a real browser flow: login, upload, quality, white background, views, info, style, storyboard, render, result.
5. Check admin console at 320px, 768px and 1440px for horizontal overflow and undersized controls.

Do not claim completion without fresh evidence. Report which real-provider paths remain unverified.

## Current known limitations

- Real provider credentials are absent; the text-provider integration has not been validated against a live supplier.
- The read-only prompt-review model is not enforced; only owner confirmation plus audit exists.
- Image/video nodes are simulated.
- Setup UI is API-tested; the owner setup page has not had a full browser E2E.
- Single-process worker only; not safe for multi-instance consumption yet.

## Memory backup standard

When the user asks to create or update `memory.back`, interpret it as a seven-file project knowledge bank. The seven thematic roles come from the reference screenshot, but the actual filenames must be adapted to the current project rather than copied blindly.

For SHOTONE, the current files are:

1. `SHOTONE-产品背景.md`
2. `SHOTONE-当前状态.md`
3. `SHOTONE-技术环境.md`
4. `SHOTONE-架构设计.md`
5. `SHOTONE-进度追踪.md`
6. `SHOTONE-项目概要.md`
7. `SHOTONE-修复日志.md`

Maintain these curated files instead of dumping raw memory copies. The `memory-bank/` directory must contain exactly seven Markdown files at its top level: do not add a README, index, archive, subdirectory, frontmatter wrapper or extra notes. Create dated raw archives only when the user explicitly asks, and keep them outside `memory-bank/`. Never include API keys, passwords, TOTP secrets, demo tokens, databases or uploaded assets.

For a different project, keep the same seven-role format but derive project-specific names from that project's domain and terminology. Do not blindly reuse the SHOTONE filenames.

Workflow order is mandatory and must never be reversed:

1. Create the Git snapshot for the current working state first.
2. Update the memory bank after the snapshot is committed.

Never update the memory bank before the snapshot. If a task requests both, commit the current state first, then write the memory-bank changes.

## Working style

- Read the relevant `memory-bank` files before substantial work, especially `SHOTONE-当前状态.md`, `SHOTONE-架构设计.md` and `SHOTONE-修复日志.md`.
- After major features, migrations or operational changes, update the affected `memory-bank` file; keep it curated instead of appending raw logs.
- For substantial features, read the spec/plan and update `shotone/PLAN.md` before coding.
- Keep changes inside SHOTONE unless the user explicitly includes legacy files.
- Preserve approved product decisions; ask only when a new decision affects operations, security, cost or user experience.
- Prefer concrete, reviewable changes over broad rewrites.
- Do not commit, push, deploy or publish unless the user explicitly asks.
