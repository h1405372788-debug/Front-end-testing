# SHOTONE Backend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or superpowers:subagent-driven-development. Steps use checkbox syntax.

**Goal:** 为 SHOTONE 交付可运行的单机后端、管理后台、真实登录、九步任务闭环、告警、备份和审计。

**Architecture:** Node 原生 HTTP + SQLite WAL + 本地文件，单进程同源提供前端、后台和 API。首期单工作区、owner/operator 两种角色；真实文本线路可选，其他生成模拟。

**Tech Stack:** Node.js 26、ES Modules、`node:sqlite`、`node:crypto`、`node:test`、原生 HTML/CSS/JS。

**Spec:** `docs/superpowers/specs/2026-12-01-shotone-backend-design.md`

## Global Constraints

- 零第三方运行依赖，断网可启动。
- 密钥、密码、会话、审计不得写入普通日志。
- 所有写接口鉴权 + CSRF；owner 才可管理密钥、提示词、工作流、备份、用户。
- 上传只允许 JPEG/PNG/WebP，校验签名、大小和路径边界。
- 任务运行中固定提示词与工作流版本；发布只影响新任务。
- 后台 320px 起无横向滚动，点击目标 ≥44px，输入框字号 ≥16px。

---

### Task 1: 配置、加密与数据库

**Files:** `shotone/package.json`、`server/lib/config.mjs`、`server/lib/crypto.mjs`、`server/lib/db.mjs`、`tests/core.test.mjs`

- [ ] 写失败测试：AES-GCM 往返、错误密钥失败、密码 scrypt、数据库迁移幂等。
- [ ] 创建配置与主密钥加载；数据目录自动创建，权限错误直接退出。
- [ ] 创建 SQLite schema 和迁移：users、sessions、assets、tasks、jobs、provider_routes、provider_attempts、prompts、prompt_versions、workflow_versions、alerts、notification_channels、backups、audit_logs、settings、login_attempts。
- [ ] 运行 `node --test tests/core.test.mjs` 通过。

### Task 2: 认证、TOTP 与权限

**Files:** `server/lib/auth.mjs`、`server/lib/totp.mjs`、`tests/auth.test.mjs`

- [ ] 写失败测试：TOTP RFC 向量、恢复码哈希、会话过期、登录限流、角色权限。
- [ ] 实现 owner 初始化、密码校验、TOTP 绑定与验证、恢复码、会话、CSRF。
- [ ] 实现 owner/operator 权限矩阵。
- [ ] 测试通过。

### Task 3: HTTP、上传与安全响应头

**Files:** `server/lib/http.mjs`、`server/lib/storage.mjs`、`server/main.mjs`、`tests/http.test.mjs`

- [ ] 写失败测试：JSON 大小限制、Cookie 解析、multipart、JPEG 签名、路径穿越拒绝。
- [ ] 实现路由、静态文件、安全头、origin 校验、限流、上传存储和鉴权素材读取。
- [ ] 服务 `/`、`/admin`、`/api/health`。
- [ ] 测试通过。

### Task 4: 任务队列与九步 API

**Files:** `server/lib/tasks.mjs`、`server/lib/jobs.mjs`、`server/lib/providers.mjs`、`tests/tasks.test.mjs`

- [ ] 写失败测试：创建任务、质检、白底、三视图、资料、风格、分镜、渲染、重试。
- [ ] 实现任务状态机、持久化队列、模拟生成、任务快照、provider 线路调用和降级。
- [ ] 实现 10s/30s 重试、切备用、5 分钟主线路探测。
- [ ] 测试通过。

### Task 5: 提示词、工作流与告警备份审计

**Files:** `server/lib/prompts.mjs`、`server/lib/workflows.mjs`、`server/lib/alerts.mjs`、`server/lib/backups.mjs`、`server/lib/audit.mjs`、`tests/ops.test.mjs`

- [ ] 写失败测试：提示词发布/回滚、工作流版本快照、告警去重、备份保留 7 份。
- [ ] 实现提示词草稿/预览/发布/回滚、工作流发布、飞书告警、每日备份、30 天清理、审计。
- [ ] 种子提示词提供审阅版。
- [ ] 测试通过。

### Task 6: 管理后台

**Files:** `shotone/admin/index.html`、`admin/app.js`、`admin/styles.css`、`tests/admin-static.test.mjs`

- [ ] 实现初始化/登录/TOTP 页面。
- [ ] 实现概览、任务、线路密钥、提示词、工作流、告警、备份、审计、账户页。
- [ ] 接入全部管理 API，owner-only 控件按角色隐藏。
- [ ] 320/768/1440 检查无横向滚动和触控尺寸。

### Task 7: 前端九步对接

**Files:** `shotone/index.html`

- [ ] 启动查询会话；真实登录 + TOTP；后端在线时禁用演示登录。
- [ ] 九步流程接任务 API；生成结果、进度和素材来自服务端。
- [ ] 保留离线原型回退并明确标注。
- [ ] 多尺寸和完整流程验证。

### Task 8: 端到端验收

- [ ] `npm test` 全绿。
- [ ] 首次初始化 → 2FA 登录 → 运营者权限 → 九步任务 → 管理后台监控。
- [ ] 故障重试、模拟降级、告警、备份下载、TOTP 重置。
- [ ] 输出运行说明和已知限制。
