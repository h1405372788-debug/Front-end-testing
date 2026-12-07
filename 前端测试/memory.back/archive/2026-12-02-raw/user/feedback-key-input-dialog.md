---
name: feedback-key-input-dialog
description: For API keys, name the env var and show a masked popup dialog that writes a user-level environment variable; never ask for keys in chat
metadata:
  type: feedback
---

When a task needs a platform API key, the user's preferred flow is: assistant names the environment variable, pops up a masked input dialog, the user fills the key there, and the script writes it to the **user-level** environment variable.

**Why:** Explicit request during SiliconFlow setup ("你命名好之后弹出环境变量填写弹窗，我填写该平台api key") — keeps secrets out of chat history and out of the repo.

**How to apply:**
- On Windows, a PowerShell WinForms dialog with `UseSystemPasswordChar` works; write via `[Environment]::SetEnvironmentVariable(name, value, 'User')`.
- Validate format (e.g. `sk-...`), never echo the key, and let an existing value be kept by submitting empty.
- Downstream scripts should read the key from the env var (falling back to reading the registry via PowerShell if the process env is stale).
- If the user says they do not want to provide real information or credentials for a demo, do not ask for a key at all: switch to mock/fixture/demo mode and make the UI reviewable without secrets (see [[feedback-local-test-access]]).