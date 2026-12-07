---
name: qoder-custom-providers
description: Where Qoder Desktop stores custom/BYOK model providers and why hand-editing is the only agent-side path
metadata:
  type: reference
---

Qoder Desktop custom model providers live in `C:\Users\LEGION\.qoder-cn\settings.json` under the top-level `providers` object. Entries are keyed `qoder-custom-<uuid>` and contain `baseUrl` (often the full `.../v1/chat/completions`), `type: "openai-compatible"`, `protocol`, `authType`, `model`, a `models[]` array with context/vision/thinking capabilities, and the **API key in plaintext** (`apiKey`).

- The `qoder-settings` MCP catalog has no provider CRUD — only chat session model selection (`chat.sessions.getModels/setModel`) and the model-menu UI. Model **catalog** reads are available; provider creation is a UI wizard.
- Official CLI docs warn not to hand-configure BYOK in settings.json because provider/model catalogs are account-driven: https://docs.qoder.com/cli/custom-models.md
- Project-level `.qoder/settings.json` (Qoder CLI) only exposes `model.name` / `model.reasoningEffort`, not credentials or provider definitions.
- Vendor guidance for SiliconFlow-in-Qoder targets the IDE via Roo Code/Continue plugins, not Qoder Desktop's native providers.