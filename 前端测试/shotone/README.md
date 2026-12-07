# SHOTONE 单机后端与管理后台

零第三方运行依赖。Node 原生 HTTP + SQLite + 本地素材目录，同时提供现有前端、管理员后台和 API。

## 启动

```bash
cd shotone
npm start
```

默认地址：

- 产品向导：`http://127.0.0.1:4180/`
- 管理后台：`http://127.0.0.1:4180/admin`

首次打开管理后台会进入所有者初始化。设置密码后，把一次性 TOTP 密钥加入手机验证器，再输入 6 位动态码完成绑定。产品向导和后台使用同一套管理员账号。

## 演示入口与上线边界

- 演示入口只在本机回环地址、显式设置 `SHOTONE_DEMO_ACCESS_TOKEN` 且非生产环境时生成。
- `NODE_ENV=production` 会强制清除演示令牌，禁用 `/demo/*`、`/api/auth/demo`，且不向前端或后台注入任何演示按钮标记。
- 正式运营时不要设置 `SHOTONE_DEMO_ACCESS_TOKEN`；`npm start` 默认不会开启演示。
- 演示前端、演示后台和演示链接只用于评审，不进入正式导航、公开发布内容或搜索引擎。
- 管理后台仍要求所有者账号 + TOTP；建议在反向代理层再加 HTTPS、IP 白名单或仅内网访问。

## 数据目录

默认是 `shotone/data/`，已在 `.gitignore` 中排除：

- `shotone.sqlite`：业务数据、任务、审计、告警、版本。
- `master.key`：首次启动自动生成的本机主密钥。
- `assets/`：上传图和模拟生成素材。
- `backups/`：每日自动备份，保留最近 7 份。

生产环境建议显式设置：

```bash
SHOTONE_MASTER_KEY="$(node -e "console.log(require('crypto').randomBytes(32).toString('base64'))")"
```

设置后请妥善单独保管主密钥。备份包不包含主密钥；丢失主密钥将无法解密已保存的 API Key。

## 功能

- 所有者 + 运营者两种角色，密码 + TOTP 双因素登录。
- 九步任务落库：上传、质检、白底、三视图、资料、风格、分镜、模拟渲染、结果。
- 可选 OpenAI-compatible 文本线路，支持提示词起草和分镜生成；失败自动降级模拟。
- 线路失败按 10 秒、30 秒重试；降级后 5 分钟探测窗口由线路状态记录。
- API Key AES-256-GCM 加密，后台只显示尾号。
- 提示词草稿、预览、发布、回滚；工作流版本发布。
- 站内告警、飞书机器人 Webhook（加密保存）、每日备份、30 天素材清理、审计日志。
- 上传仅允许 JPEG/PNG/WebP；文件签名、大小、鉴权、路径边界均校验。

## 测试

```bash
cd shotone
npm test
```

覆盖加密、密码、TOTP、数据库迁移、存储、九步任务、CSRF、初始化、双因素登录、上传、后台页面，以及生产模式强制关闭演示入口。

## 接口概览

公开：

- `GET /api/health`
- `GET /api/setup/status`
- `POST /api/setup/owner`
- `POST /api/setup/confirm`
- `POST /api/auth/login`
- `GET /api/auth/session`
- `POST /api/auth/logout`

登录后：

- `POST /api/uploads`
- `GET /api/assets/:id`
- `POST/GET /api/tasks`
- `GET /api/tasks/:id`
- `POST /api/tasks/:id/white`
- `POST /api/tasks/:id/white/accept`
- `POST /api/tasks/:id/views/:index/regenerate`
- `PATCH /api/tasks/:id/info`
- `POST /api/tasks/:id/draft`
- `PATCH /api/tasks/:id/style`
- `POST /api/tasks/:id/storyboard`
- `PATCH /api/tasks/:id/shots/:index`
- `POST /api/tasks/:id/render`

管理员接口统一在 `/api/admin/*`。所有非 GET 请求需要登录 Cookie 和 `X-CSRF-Token`。

## 当前限制

- 30 秒视频、图片白底和三视图仍为服务端模拟内容；已接真实线路的是文本起草与分镜 JSON 生成。
- 提示词发布当前要求所有者显式确认，并记录审计；“独立只读审阅模型”尚未自动强制启用。
- 单进程任务队列，不支持多实例消费。迁移时可将 `jobs` 表换成外部队列，素材接口保持不变。
- 飞书通知需要所有者自行填写机器人 Webhook；未配置时保留站内告警。
