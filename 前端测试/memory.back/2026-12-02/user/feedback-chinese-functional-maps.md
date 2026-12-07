---
name: feedback-chinese-functional-maps
description: Project and migration diagrams use Chinese-only Mermaid, bounded node counts, numbered inventories, full functional branches, and path tables outside diagrams
metadata:
  type: feedback
---

When producing project maps or flows for this user, make them readable without Mermaid or English knowledge.

**Why:** The user said existing workflows and Mermaid diagrams are unreadable ("现有工作流和图看不懂，Mermaid 图也看不懂"; "Mermaid 图里全是术语和英文单词"). They need plain Chinese maps before doing vibe-coding secondary development.

**How to apply:**
- All prose in Chinese; keep code/paths/filenames as-is. Necessary terms may appear once as "中文（英文）".
- Mermaid display text must be all Chinese: node IDs `U1/U2`, `S1/S2`, `P1/P2`; Chinese edge labels; Chinese subgraph titles; no English words as display text.
- Max 15 nodes per general analysis diagram; one question per diagram; before the chart write "这张图回答：…"; after it write "三句话看懂：…", a node-number table, and a modification hint. Split complex flows into "总览图 + 子流程图".
- For migration implementation diagrams, describe the full path from user action to entry, validation, business processing, data reads/writes, external calls, return handling, state update, exception branches, and end. Include success, failure, no-permission, and empty-data branches where relevant.
- Do not put English file paths inside Mermaid. Put project-B file paths, functions, interfaces, and data tables in a path-explanation table after the diagram.
- Separate user functions from software functions; never mix them in one diagram. A support map may show both only in clearly separated subgraphs. User function = who + scene + action + result; software function = business language, no Service/API/DB/Queue jargon.
- Hierarchy: ≤7 first-level functions, ≤5 second-level per first-level. Overview first, then one main flow.
- Function tables include: ID, Chinese name, type (user/software), who uses/supports whom, scene, action, result, evidence path, priority (P0/P1/P2), secondary-development focus.
- For full project breakdowns, provide an ordered numbered function inventory. Treat the number as the stable handle for later questions.
- When the user names a function number, output only that function's implementation Mermaid and remove unrelated nodes, providers, and branches.
- Ask at most 5 key questions when information is insufficient; mark "待确认" instead of guessing.
