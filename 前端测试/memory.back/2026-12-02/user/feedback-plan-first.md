---
name: feedback-plan-first
description: For non-trivial builds write PLAN.md first and wait for approval; deliver in phases with demo/self-test/pending confirmations; offer 2–3 options on ambiguity
metadata:
  type: feedback
---

For non-trivial builds: produce a plan document (PLAN.md) covering tech choices, directory layout, data model, and milestones **before** writing business code, then stop and wait for explicit confirmation.

**Why:** This is the user's stated working agreement for multi-phase builds ("先规划后编码…等我确认后再开始实现"; "遇到不确定的产品决策，先给 2-3 个方案让我选，不要擅自决定"). It is how they keep review scope small.

**How to apply:**
- Deliver each phase with: runnable demo, self-test notes, completed list, and pending confirmation points; update PLAN.md progress each phase.
- When a product decision is genuinely ambiguous, present 2–3 options with a recommendation instead of deciding silently.
- Do not dump thousands of lines at once; commit file-by-file/module-by-module for review.
- For very large multi-task plans, offer subagent-driven execution (fresh agent per task plus controller review). After the user chooses it, execute continuously without asking “继续吗？” between tasks; stop only for blockers, irreversible/destructive actions, or security-sensitive decisions.
- The user may ask to jump to a later task while a prerequisite task is still running — sometimes repeating the same “继续执行 Task N” request after a dependency hold. Treat repetition as urgency, not permission to violate sequencing. Re-check the prerequisite’s actual commit/report; if the dependency is real, don’t start the full dependent task. When a disjoint, independently testable slice exists (e.g. library-only work with no shared files), proceed with that slice, defer integration/route mounting, and record the scope ruling. They accept waiting when the dependency is stated plainly.
- Deviations from the approved plan (e.g. a newer library major version than planned) must be recorded in PLAN.md and reported.