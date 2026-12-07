# SHOTONE 一图成片

SHOTONE 把一张产品图转成一支 30 秒产品短片。项目包含 9 步产品向导、单机 Node 后端、管理员后台和版本化运营系统。

当前仓库位于 `E:\Qoder\ordercreate\前端测试`，是一个独立的 SHOTONE 项目副本。

## 当前部署状态

- Qoder Sites 已发布一个**私有前端离线演示**：
  `https://shotone-film-demo-hm4etuhqva3.qoder.zone`
- 线上版本只包含 `shotone/index.html` 的静态演示，不包含管理后台、Node 服务、SQLite 或真实任务 API。
- 线上演示的登录、上传示例、质检、白底、三视图、分镜和渲染均在本机浏览器中模拟。
- 管理员后台和生产后端仍只在本地运行。
- 新站点默认私有，需要 Qoder 账号访问；不要把它当作正式生产后台。

## 线上/本地能力对照

| 能力 | Qoder Sites 线上演示 | 本地完整服务 |
|---|---|---|
| 九步前端 | 可用 | 可用 |
| 演示登录 | 可用 | 可用 |
| 真实账号 + TOTP | 无 | 可用 |
| 管理后台 | 无 | 可用 |
| 任务落库 | 无，页面内模拟 | SQLite 持久化 |
| 上传与素材 | 不保存 | 本地安全存储 |
| 文本线路 | 无 | 可选 OpenAI-compatible |
| 告警/备份/审计 | 无 | 可用 |

## 快速启动完整本地服务

环境要求：Node.js `>=24`。

```bash
cd "E:\Qoder\ordercreate\前端测试\shotone"
npm start
```

默认地址：

- 前端：`http://127.0.0.1:4180/`
- 管理后台：`http://127.0.0.1:4180/admin`
- 健康检查：`http://127.0.0.1:4180/api/health`

首次打开后台会进入所有者初始化，设置密码并绑定 TOTP 动态验证码。详细运行说明见 [shotone/README.md](./shotone/README.md)。

## 测试

```bash
cd "E:\Qoder\ordercreate\前端测试\shotone"
npm test
```

当前基线：

- 后端与 HTTP 测试：16 项通过。
- 浏览器九步闭环：通过。
- 管理后台九个标签页：可渲染。
- 320 / 768 / 1440：无横向溢出，触控目标不小于 44px。

## 目录

```text
前端测试/
├─ README.md                         本文件
├─ AGENTS.md                         代理工作规则
├─ memory-bank/                      7 文件项目记忆库
├─ memory.back/                      原始记忆快照
├─ docs/superpowers/
│  ├─ specs/                         后端设计规格
│  └─ plans/                         实施计划
├─ shotone/
│  ├─ index.html                     九步前端
│  ├─ admin/                         管理后台
│  ├─ server/                        Node 后端
│  ├─ tests/                         测试
│  ├─ PLAN.md
│  └─ README.md                      完整运行手册
└─ .SHOTONE 一图成片（在线演示）.qoder.site
                                      Qoder Sites 私有绑定
```

`dist/` 是线上静态演示的构建输出，不进入 Git。

## 核心功能

- 九步流程：上传、质检、白底、三视图、资料、风格、分镜、渲染、结果。
- 所有者 / 运营者双角色，密码 + TOTP 登录。
- 单工作区、单机、单进程，无公开注册。
- 任务和素材本地持久化。
- 可选真实文本线路，用于资料起草与分镜；失败自动降级模拟。
- 提示词和工作流版本：草稿、预览、发布、回滚。
- 站内告警、飞书机器人、每日备份、30 天素材清理、审计日志。
- API Key AES-256-GCM 加密，后台只显示尾号。

## 数据与安全

- 运行数据默认在 `shotone/data/`，已被 Git 忽略。
- `master.key`、SQLite、上传素材、备份包和演示令牌不得提交或公开。
- 正式运营必须设置 `NODE_ENV=production`，并**不要**设置 `SHOTONE_DEMO_ACCESS_TOKEN`。
- 生产模式会强制关闭 `/demo/*`、`/api/auth/demo` 和演示 UI 标记。
- 管理后台只能由所有者和运营者访问；公网部署前应加 HTTPS、反向代理和访问限制。
- 当前仓库只允许用户本人使用演示后台，未经确认不得扩大监听地址或公开管理入口。

## 当前限制

- 线上 Qoder Sites 版本只有前端演示，不是完整产品。
- 真实文本供应商尚未联调，没有有效供应商密钥。
- 白底、三视图和 30 秒视频仍是模拟，不得描述为真实 AI 生成。
- 高风险提示词发布需要所有者人工确认和审计；独立只读审阅模型尚未强制启用。
- 单进程任务队列，不支持多实例消费。
- 初始化页只经过 API 测试，缺少完整浏览器端到端。

## 文档

- [代理规则](./AGENTS.md)
- [SHOTONE 产品背景](./memory-bank/SHOTONE-产品背景.md)
- [SHOTONE 当前状态](./memory-bank/SHOTONE-当前状态.md)
- [SHOTONE 技术环境](./memory-bank/SHOTONE-技术环境.md)
- [SHOTONE 架构设计](./memory-bank/SHOTONE-架构设计.md)
- [SHOTONE 进度追踪](./memory-bank/SHOTONE-进度追踪.md)
- [SHOTONE 项目概要](./memory-bank/SHOTONE-项目概要.md)
- [SHOTONE 修复日志](./memory-bank/SHOTONE-修复日志.md)
- [后端设计规格](./docs/superpowers/specs/2026-12-01-shotone-backend-design.md)
- [后端实施计划](./docs/superpowers/plans/2026-12-01-shotone-backend.md)
