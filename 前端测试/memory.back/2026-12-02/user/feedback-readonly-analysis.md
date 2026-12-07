---
name: feedback-readonly-analysis
description: Default to read-only staged analysis; no source changes until approval; migration packages are created only in the source-B workspace after stage gates
metadata:
  type: feedback
---

When asked to analyze a project or plan secondary development, start read-only and treat the codebase as untouchable until the user explicitly approves development.

**Why:** The user's hard constraints for their "项目功能翻译官 + 二次开发导航员" workflow: without an explicit "进入开发阶段并批准某改造点", do not modify/create/delete source, config, dependencies, lockfiles, DB migrations, or scripts; no auto-refactor, formatting, dependency install, build, or environment-changing commands. They want to learn the project without risking it.

**How to apply:**
- Stage 0: a ≤300-character read-only inventory plan (what to read/skip, output, risks) and ask permission before reading.
- Stages 1–3: overview → user functions/main flow → software functions/support map; pause for confirmation after each stage.
- Stage 4: secondary-development roadmap (task card, P0/P1/P2, risk, read-only file refs, acceptance, rollback; one change point per batch). Stage 5 only after explicit "进入开发阶段并批准某改造点"; plan first, then minimal diff.
- Read only necessary docs/routes/pages/components/controllers/services/schemas; skip `node_modules`, `dist`, `build`, `.git`, caches, secrets/`.env`.
- Keep analysis in the conversation. Write to `docs/qoder-analysis/` only when the user says "落盘"; never write into source directories.
- In loop-style decomposition, show percentage progress at each stage and leave a short stage record in the chat so work can resume after a crash. Do not create progress files unless asked.
- Stop and give improvement suggestions if the same error remains unresolved after three attempts or progress is stuck for more than three minutes.
- Every conclusion gets an evidence path; missing evidence → "待确认" + open question, never guess (see [[feedback-flag-gaps]]).
- In cross-project migration work, never modify project A or project B source during analysis. Stages 0–3 remain chat-only; after boundary and feasibility confirmation, stage 4 may create `migration_package_<功能名>_<日期>/` and a ZIP only inside the project-B workspace.
- Migration packages must exclude secrets, tokens, `node_modules`, build outputs, caches, logs, and unrelated large files. End every stage with an explicit confirmation request before proceeding.
- Distinct from [[feedback-plan-first]]: that governs implementation; this governs analysis before implementation.
