# 架构设计

## 总览

同源单进程结构：

```text
Browser
  ├─ /              shotone/index.html 九步前端
  ├─ /admin         原生 HTML/CSS/JS 管理后台
  └─ /api           JSON 接口 + 素材读取
                │
                ▼
        Node HTTP 服务（单进程）
          ├─ 认证 / CSRF / 限流
          ├─ 任务 API 与持久化队列
          ├─ 文本线路适配与降级
          ├─ 提示词 / 工作流版本
          ├─ 告警 / 备份 / 审计
          └─ SQLite + 本地文件
```

## 前端

- 一个全局状态对象和 9 个屏幕，不拆分 HTML。
- 登录门槛独立于 9 步编号。
- 前端启动先检查 `/api/health` 和 `/api/auth/session`。
- 后端在线：真实登录、上传、任务和结果来自 API。
- 后端不可达：保留离线原型模式，但不得描述为真实服务。
- 登录需要密码 + TOTP；演示模式可由本机演示令牌创建会话。
- 响应式断点：`<640`、`640–1023`、`1024–1439`、`1440–1919`、`≥1920`。
- 桌面右栏 sticky 预览，移动端底部固定操作条，横屏手机步骤条横向滚动。

## 后端模块

| 文件 | 责任 |
|---|---|
| `server/main.mjs` | HTTP 路由、静态文件、启动、后台工作循环、维护任务 |
| `server/lib/db.mjs` | SQLite schema、设置、审计 |
| `server/lib/auth.mjs` | 密码、TOTP、会话、角色、登录限流 |
| `server/lib/crypto.mjs` | scrypt、AES-256-GCM、哈希、随机令牌 |
| `server/lib/totp.mjs` | RFC 6238 TOTP |
| `server/lib/http.mjs` | JSON、multipart、Cookie、安全头、文件响应 |
| `server/lib/storage.mjs` | 上传签名、素材落盘、路径防护、过期清理 |
| `server/lib/providers.mjs` | OpenAI-compatible 文本线路、尝试记录 |
| `server/lib/tasks.mjs` | 九步任务状态机、job、模拟生成、降级 |
| `server/lib/ops.mjs` | 提示词、工作流、告警、飞书、备份、仪表盘 |

## 数据模型重点

- `users`：owner / operator，TOTP，恢复码哈希。
- `sessions`：令牌哈希、CSRF、过期时间。
- `assets`：素材元数据、哈希、到期时间；文件在本地目录。
- `tasks`：九步状态、JSON 快照、生成模式、错误。
- `jobs`：持久化任务队列。
- `provider_routes` / `provider_attempts`：线路、密钥尾号、失败记录。
- `prompts` / `prompt_versions`：草稿、发布、归档。
- `workflow_versions`：节点与提示词绑定快照。
- `alerts` / `notification_channels` / `backups` / `audit_logs`。

## 任务链路

1. 上传素材通过文件头校验后落盘。
2. 创建 task，进入质检 job。
3. 质检、白底、三视图使用服务端模拟生成。
4. 资料保存到 task JSON。
5. 分镜优先调用真实文本线路，失败后使用 mock，并标记 `generation_mode`。
6. 渲染按开始时间推进模拟进度，完成时生成结果占位素材。
7. 运行中任务固定使用创建时的提示词/工作流版本。

## 线路与降级

- 可选一条主 OpenAI-compatible 文本线路和备用线路。
- 主线路失败后 10 秒、30 秒重试；再失败切备用；无可用线路则 mock fallback。
- 失败线路标记 `degraded`，记录 `last_error` 和 `next_probe_at`。
- 每 5 分钟允许重新探测；故障产生站内告警，可推送飞书。
- 不静默伪装真实生成结果。

## 认证与权限

- 首次运行初始化 owner。
- 所有者管理密钥、提示词、工作流、备份、账户和设置。
- 运营者处理任务和查看告警，不接触密钥。
- 密码 scrypt；TOTP 密钥加密；恢复码只存哈希。
- Cookie HttpOnly、SameSite=Strict，生产中 Secure。
- 所有写操作校验会话与 CSRF。

## 提示词与工作流

- 提示词状态：draft → published → archived。
- 支持草稿、预览、发布、回滚。
- 工作流版本发布后只影响新任务。
- 高风险发布要求所有者显式确认并记录审计。
- 独立只读审阅模型尚未强制接入，这是已知差距。

## 告警、备份、审计

- 告警去重，支持站内和飞书 Webhook。
- 每日自动备份数据库与素材，保留 7 份；备份不包含主密钥。
- 素材 30 天清理，任务记录保留。
- 审计覆盖登录、密钥变更、发布、备份和关键后台操作。

## 演示边界

- 演示访问仅在显式演示令牌 + 非生产环境 + 本机回环时存在。
- `NODE_ENV=production` 强制清除演示令牌和演示 UI 标记。
- 生产环境不得链接演示前端或演示后台。
- 当前服务只面向用户本人评审。
