---
name: user-profile
description: User works in a product-owner/director role on Qoder Desktop (Windows), writes detailed Chinese specs, and accepts recommended defaults
metadata:
  type: user
---

The user communicates in Chinese and works like a product owner + tech lead: they hand over detailed specs (tech stack, data models, acceptance criteria, phase plans), expect senior full-stack/product-engineering quality, review each increment, and ask for runnable demos.

- Accepts recommendations wholesale: answered a 4-question decision batch with "按推荐", and later approved six architecture decisions (D1–D6) with the same phrase. Present a recommended option first and they will usually take it.
- Delegates code-level technical choices to the agent but wants plain-language control over product, security, auth, storage, failover, and operations decisions; approves architecture/spec/prompt stages explicitly, then expects continuous task execution.
- When a multi-task backend is running, repeatedly asks to “继续执行 Task N” and may name a task whose prerequisite is still in progress; expects the agent to keep the pipeline moving via disjoint slices or to hold with a concrete reason, not to stall silently.
- Iterative product-design behavior: after a working version, asks for concrete refinements (e.g. fully responsive, hover/click-triggered ink bloom) rather than a full redesign; also asks to materialize designs in M3E and publish a live link.
- Actively tests the running UI themselves during development (observed interacting with the shared browser: opened color pickers, resized elements) — coordinate around concurrent edits.
- Wants Chinese UI copy and Chinese discussion.
- Expects honest status reporting: prefers an explicit list of what is unbuilt/unverified/risky over a polished "done" summary (see [[feedback-flag-gaps]]).
- Environment: Windows, Qoder Desktop 0.5.17, Node 26, pnpm 12, ffmpeg installed at `D:\tools\ffmpeg\bin`.
- For unfamiliar open-source projects, works as a secondary-development navigator client: wants plain-language Chinese functional maps and Chinese-only Mermaid diagrams before touching code, with staged pauses for confirmation (see [[feedback-chinese-functional-maps]], [[feedback-readonly-analysis]]).
- Uses "vibe coding" for secondary development of open-source projects; wants a functional map and a safe change route before any code changes.
- Prefers local-first, runnable demos with isolated demo data. When reviewing a new build they often ask for a clickable link “without entering real information” and may want to browse features without submitting uploads or mandatory forms; supply a demo session and skip paths rather than credential paperwork (see [[feedback-local-test-access]]).