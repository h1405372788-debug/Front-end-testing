---
name: project-shotone-backend
description: SHOTONE is a separate new one-image-to-30s-video product under shotone/; do not reuse Zhirun assets; local frontend/backend scope, decisions, and known limits
metadata:
  type: project
---

SHOTONE is a new, separate product project inside `E:\Qoder\ordercreate`, primarily under `shotone/`. It is unrelated to the older Zhirun brand site in the workspace root. The user stated: “这是一新项目，不要参考我之前的素材” and later “暂时不会提交资料，做功能浏览.”

**Why:** The workspace contains multiple projects; reusing Zhirun copy, imagery, branding, or backend assumptions would contaminate SHOTONE. Early review is about the framework and flow, not real uploads or submissions.

**How to apply:** Work only from SHOTONE files/docs when the task names SHOTONE or the 9-step one-image-to-video flow. Keep demo/sample paths and allow skipping data entry during framework review. Do not pull old brand assets.

Product scope and accepted decisions (2026-12-01):
- One product image → 9-step wizard → 30-second product film, plus an operations admin console.
- Single-machine, single-process Node service with built-in SQLite and local file storage; frontend, admin, and API are same-origin.
- Single workspace with owner and operator roles: owner controls keys/prompts/workflows/backups/settings; operator handles tasks and day-to-day content only. No public multi-tenant registration.
- Password + TOTP two-factor login; API keys encrypted with AES-256-GCM and shown only by last four; assets retained 30 days; daily backups retained 7.
- One optional OpenAI-compatible real text route for copy/storyboard. White-background, three-view, and 30-second video generation remain simulated. Route policy: retry after 10s and 30s, then fall back; primary probe after 5 minutes; in-app plus optional Feishu alerts.
- Prompt and workflow versions use draft → preview → publish → rollback; running tasks keep their version snapshot. High-risk publish currently requires explicit human confirmation plus audit; an automatic read-only reviewer is not yet enforced.
- Admin console covers overview/tasks/providers/prompts/workflows/alerts/backups/users/audit/settings.

Current delivery status (2026-12-01): frontend and backend are locally implemented and verified; 16 backend/HTTP tests and a browser end-to-end 9-step task pass; admin login and nine tabs render at 320/768/1440 with no horizontal overflow. Real provider integration is unverified because no real key exists; simulated image/video must not be described as real. Setup page was API-tested, not fully browser-tested.

Demo/review boundary: use isolated demo data (e.g. `.work/shotone-e2e-data`) and temporary loopback-only demo access. Never ask for real information to open the demo; see [[feedback-local-test-access]]. Feishu webhook may be absent; keep in-app alerts available. Do not enter real secrets into demo data.

Operations requirement from the user (2026-12-01): before any production/operations launch, hide/disable both demo frontend and demo backend. Assume only the user may enter the admin console. Production mode (`NODE_ENV=production`) now forcibly removes demo access even if `SHOTONE_DEMO_ACCESS_TOKEN` is set; demo UI markers are not injected. Normal production start must not set the demo token. Current loopback demo links are review-only and must never be published or included in production.
