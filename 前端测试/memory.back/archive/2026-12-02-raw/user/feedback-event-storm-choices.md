---
name: feedback-event-storm-choices
description: Run event storms as immediate multiple-choice batches with a recommended option first, then summarize decisions and request stage confirmation
metadata:
  type: feedback
---

When the user asks for an event storm or migration discovery—and for non-technical product, security, auth, storage, failover, or operations decisions—use immediate multiple-choice questions instead of long open-ended questionnaires. Leave technical/code implementation choices to the agent unless they materially change risk or scope.

**Why:** The user explicitly corrected the format with “以选择题形式即时对我发起事件风暴” and later said that every non-technical issue may be raised as an event-storm choice popup, while technical/code issues can be decided by the agent. They prefer fast, reviewable decisions and usually accept the recommended default.

**How to apply:**
- Use `AskUserQuestion` in batches of up to four questions; put the recommended option first and label it “推荐”.
- Cover business goal, user role/scenario, trigger, input/output and acceptance, modules/data/external systems, preconditions/postconditions, exclusions, priority, and migration style.
- For backend work, explicitly surface admin UX, auth/session policy, isolation, failover/notification policy, secret storage, prompt-injection posture, hot-switch/A-B scope, backup/restore, and operator visibility; keep schema/function/file decomposition as agent decisions.
- Summarize the selected answers before the next batch so the user can catch misunderstandings early.
- If the user returns a combined or ambiguous answer (for example “1和2结合”, a stray “12”, or two labels merged), restate your interpretation in one short sentence and ask them to confirm that single point before proceeding. Do not silently map it to one option.
- After enough answers, produce the event-storm table and migration boundary, then ask for confirmation before entering the next stage. See [[feedback-plan-first]].
