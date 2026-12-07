# 技术环境

## 运行平台

- 开发环境：Windows。
- Node.js：当前实测为 26.13.1；`package.json` 要求 `>=24`。
- 使用 `node:sqlite`、`node:http`、`node:crypto`、`node:test`。
- 运行时不依赖第三方包，不需要 `npm install`。
- Git Bash 可用于测试与运维命令。

## 目录

```text
前端测试/
├─ AGENTS.md
├─ README 由 shotone/README.md 提供
├─ memory-bank/                 维护中的项目知识
├─ memory.back/                 原始记忆快照
├─ docs/superpowers/
│  ├─ specs/2026-12-01-shotone-backend-design.md
│  └─ plans/2026-12-01-shotone-backend.md
└─ shotone/
   ├─ index.html                单文件九步前端
   ├─ admin/                    管理后台
   ├─ server/                   后端
   ├─ tests/                    Node 测试
   ├─ PLAN.md
   └─ README.md
```

## 命令

```bash
cd "E:\Qoder\ordercreate\前端测试\shotone"
npm start
npm test
node --check server/main.mjs
```

## 默认地址

- 前端：`http://127.0.0.1:4180/`
- 后台：`http://127.0.0.1:4180/admin`
- 健康检查：`http://127.0.0.1:4180/api/health`

演示服务可能使用其他端口，以实际启动输出和健康检查为准。

## 环境变量

- `PORT`：端口，默认 4180。
- `HOST`：监听地址，默认 127.0.0.1。
- `SHOTONE_DATA_DIR`：数据目录，默认 `shotone/data`。
- `SHOTONE_MASTER_KEY`：32 字节 base64 主密钥；未设置时生成 `data/master.key`。
- `SHOTONE_DEMO_ACCESS_TOKEN`：仅用于非生产本机演示；生产环境会被强制忽略。
- `NODE_ENV=production`：关闭演示入口、演示 UI 与不安全 Cookie。

## 数据目录

`shotone/data` 包含：

- `shotone.sqlite` / WAL 文件
- `master.key`
- `assets/`
- `backups/`

这些内容不进入 Git。不要复制主密钥或 SQLite 到公开位置。

## 测试入口

- `shotone/tests/core.test.mjs`
- `shotone/tests/auth.test.mjs`
- `shotone/tests/tasks.test.mjs`
- `shotone/tests/ops.test.mjs`
- `shotone/tests/http.test.mjs`

## 前端约束

- `shotone/index.html` 是单文件，CSS/JS 内联。
- 断网时可运行；后端不可达时保留离线原型能力。
- 无外部字体、图片、CDN 或前端框架。
- 管理后台是独立的原生 HTML/CSS/JS 应用。
