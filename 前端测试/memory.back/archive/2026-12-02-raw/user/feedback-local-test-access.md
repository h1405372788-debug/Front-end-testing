---
name: feedback-local-test-access
description: For local admin/product QA, give one-click demo URLs backed by isolated demo data; never require real credentials, PII, uploads, or mandatory forms just to browse
metadata:
  type: feedback
---

When the user wants to inspect a local admin or product flow without real information, hand them direct one-click URLs that create a demo session automatically and land on the page. Use isolated demo data and never ask them to enter real credentials, API keys, email addresses, or other PII.

**Why:** On 2026-12-01 the user first hit the fake-mail “send login link” trap, then after the backend build asked: “给我可打开的后台链接，但我不想输入真实信息.” A local demo access link backed by an isolated `.work` dataset unblocked review immediately. They also said “暂时不会提交资料/上传文件，做功能浏览” — forcing required forms or uploads during framework review blocks the stated goal.

**How to apply:**
- Prefer an environment-gated, loopback-only demo entrance with a random token; provide separate admin and product URLs when both exist.
- Start it against isolated demo data, never production data, and say explicitly that no real information should be entered.
- Provide the exact clickable URL, note that the local service must remain running, and state that the token/session may expire or disappear after a restart.
- In demo/browse mode, allow skipping required form fields and real uploads; use sample assets and clearly label simulated results.
- If email is simulated, explain that the send button writes to a fake outbox and does not redirect.
- Never put real secrets in chat, demo fixtures, screenshots, or committed files; see [[feedback-key-input-dialog]].
- Keep manual-QA links reusable rather than single-use when practical.
