# 项目概要

## 项目

SHOTONE 一图成片：一张产品图，通过 9 步向导生成 30 秒产品短片；配套所有者/运营者后台。

## 当前代码位置

`E:\Qoder\ordercreate\前端测试\shotone`

## 关键入口

- 前端：`shotone/index.html`
- 后台：`shotone/admin/index.html`
- 后端：`shotone/server/main.mjs`
- 测试：`shotone/tests/`
- 运行说明：`shotone/README.md`
- 设计规格：`docs/superpowers/specs/2026-12-01-shotone-backend-design.md`
- 实施计划：`docs/superpowers/plans/2026-12-01-shotone-backend.md`

## 运行

```bash
cd "E:\Qoder\ordercreate\前端测试\shotone"
npm start
npm test
```

默认：

- 前端：`http://127.0.0.1:4180/`
- 后台：`http://127.0.0.1:4180/admin`

演示可能运行在其他本机端口；先检查 `/api/health`。

## 角色

- 所有者：全部后台能力，包括密钥、提示词、工作流、备份、账户、设置。
- 运营者：任务、业务内容和查看告警，不接触密钥。
- 单工作区，不做公开注册。

## 能力矩阵

| 能力 | 状态 |
|---|---|
| 登录 + TOTP | 已实现 |
| 上传与任务落库 | 已实现 |
| 质检 / 白底 / 三视图 | 模拟 |
| 资料与 AI 起草 | 模拟/可选真实文本 |
| 分镜 | 可选真实文本，失败降级模拟 |
| 30 秒视频 | 模拟 |
| 管理后台 | 已实现 |
| 提示词/工作流版本 | 已实现 |
| 告警/备份/审计 | 已实现 |
| 真实图片/视频供应商 | 未接入 |

## 安全底线

- 密钥加密入库，不显示明文。
- 不记录密码、TOTP 密钥、Webhook 或 API Key。
- 上传只允许 JPEG/PNG/WebP。
- 写接口必须鉴权 + CSRF。
- 生产环境强制关闭演示入口。
- 不擅自公网开放或扩大监听地址。

## 验证基线

- 后端与 HTTP 测试 16 项通过。
- 浏览器九步闭环通过。
- 后台九栏渲染通过。
- 320/768/1440 无横向溢出。

## 维护顺序

- 先创建 Git 快照，再更新 memory bank；顺序不可颠倒。
- memory bank 只做整理后的项目知识，不替代 Git 历史。

## 一直记住

- 这是新项目，不引用旧 Zhirun 素材。
- 模拟能力不能描述为真实生成。
- 未验证的真实供应商路径必须明确标注。
- 用户要求正式运营时隐藏演示前端和演示后台。
