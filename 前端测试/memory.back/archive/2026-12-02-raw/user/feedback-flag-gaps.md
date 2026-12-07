---
name: feedback-flag-gaps
description: When work is incomplete, unverified, or risky, state it explicitly instead of letting a completion summary imply full success
metadata:
  type: feedback
---

Never let a wrap-up imply more than was actually achieved. If part of a task is not built, not verified, or risky, list it explicitly — even when everything visible works.

**Why:** After a milestone summary that said the flow was "全流程闭环打通", the user replied: "完成不了时，将问题指出来。" A polished "done" reads as concealment to them; they want the gap list up front.

**How to apply:**
- In phase wrap-ups, split into: (A) requirements not built, (B) built but not verified, (C) risks/defects — each item stating what was actually verified and what remains.
- Do not mark an acceptance criterion ✅ when it is only satisfied under a narrower interpretation; mark it and state the interpretation.
- When verification tooling cannot exercise a path (e.g. Fabric ignores synthetic pointer events), say that path is unverified instead of implying it was tested.
- When the platform cannot provide a requested guarantee (for example no native server cron, Secret values cannot be read back, or one-function deployment limits service splitting), state the exact limitation and choose/record a best-effort fallback. Do not imply the stricter SLA or capability exists.
- Fix P0 risks immediately and report the fix (e.g. a key-holding local API bound to `0.0.0.0` must bind `127.0.0.1`); ask before broader unrequested work.
- Keep promoting the missing/unverified items into the plan's tracker so they are not lost (see [[project-poster-studio]] §19).
- For analysis/research deliverables, attach an evidence path to every conclusion; if evidence is missing, write "待确认" and list the open question instead of filling the gap with an assumption.