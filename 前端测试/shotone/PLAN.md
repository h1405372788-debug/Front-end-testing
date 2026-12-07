# SHOTONE 一图成片 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 交付一个断网可用、单文件、9 屏状态机驱动的「SHOTONE 一图成片」跨设备产品向导原型。

**Architecture:** 仅创建一个 `index.html`，CSS、SVG、JavaScript 全部内联。登录门槛位于 9 步向导之前，模拟账号校验后进入向导，不占用步骤编号。一个全局状态对象保存登录态、示例图、质检结论、白底与三视图状态、表单、风格、分镜和渲染进度，`render(screen)` 根据状态切换 9 个语义化屏幕。布局使用流式主区域与 sticky 桌面侧栏，移动端顶部/底部条使用 fixed 并接入 visualViewport 安全区处理。本轮不接入真实文件上传、拍照或文件处理。

**Tech Stack:** 原生 HTML5、CSS3、ES2020 JavaScript、内联 SVG 占位图、setTimeout/setInterval。

**Spec:** 用户本轮完整需求与 M3E 设计稿（上传、桌面工作台、风格、结果）；M3E 链接记录在本计划末尾。

## Global Constraints

- 单文件、零外部依赖；不请求 CDN、字体、图片或第三方库，断网可完整操作。
- viewport 必须为 `width=device-width,initial-scale=1,viewport-fit=cover`。
- 页面以 `min-height:100vh` 起始并覆盖 `min-height:100svh`；适用区域覆盖 `100dvh`。
- 固定元素接入 `env(safe-area-inset-*)`，底部操作条 `padding-bottom:calc(12px + env(safe-area-inset-bottom))`。
- 禁止 `html{overflow-x:hidden}`；长文本 `overflow-wrap:anywhere`，局部代码/标签容器 `overflow:auto`。
- 所有可点元素至少 44×44px；hover 仅出现在 `@media (hover:hover) and (pointer:fine)`。
- 所有 input/textarea 字号至少 16px；上传与拍照入口仅保留界面占位，不读取或处理真实文件。
- 320px 起无横向滚动；640/1024/1440/1920 断点按需求重排；≥1920 整体限宽 1440px。
- 横屏手机（landscape 且 max-height:480px）使用 44px 头部/底部、横向步骤条与独立主内容滚动。
- 不使用 CSS 嵌套、`:has()`、裸 `@container`；backdrop-filter 仅增强且有纯色回退。
- toast、aria-live、focus-visible、prefers-reduced-motion 全部实现。

---

### Task 1: 建立单文件骨架与验证基线

**Files:**
- Create: `shotone/index.html`
- Test: 使用静态断言和浏览器视口检查

**Interfaces:**
- Consumes: 无
- Produces: 完整文档骨架、设计令牌、reset、layout、components、responsive、motion、a11y CSS 分区

- [ ] 写入 `<!doctype html>`、`lang="zh-CN"`、指定 viewport、内联 style/script 占位结构。
- [ ] 定义颜色、字号、间距、圆角、阴影、过渡令牌。
- [ ] 建立 `.app-shell`、`.topbar`、`.step-strip`、`.step-rail`、`.workspace`、`.preview-rail`、`.mobile-actions`。
- [ ] 建立按钮、卡片、表单、分段控件、toast、弹层、骨架屏、进度条组件。
- [ ] 加入静态自检函数，断言无外部 URL、无禁用 CSS、关键 viewport/安全区存在。

### Task 2: 实现登录门槛与 9 屏状态机导航

**Files:**
- Modify: `shotone/index.html`

**Interfaces:**
- Consumes: Task 1 DOM/CSS 骨架
- Produces: `showLogin()`、`completeLogin()`、`signOut()`、`state`、`SCREENS`、`goTo(screen)`、`render(screen)`

- [ ] 新增独立登录页：账号、密码、显示密码、实时校验、演示登录与退出登录。
- [ ] 登录前隐藏向导；登录后进入第 1 步，退出时清理向导状态并返回登录页。
- [ ] 定义 9 屏元数据：上传、质检、白底、三视图、资料、风格、分镜、渲染、结果。

**Files:**
- Modify: `shotone/index.html`

**Interfaces:**
- Consumes: Task 1 DOM/CSS 骨架
- Produces: `state`、`SCREENS`、`goTo(screen)`、`render(screen)`、`updateChrome()`

- [ ] 定义 9 屏元数据：上传、质检、白底、三视图、资料、风格、分镜、渲染、结果。
- [ ] 实现单一 `state` 对象，默认 `screen=1`、`maxUnlocked=1`，所有跨屏数据写入该对象。
- [ ] 实现 `goTo(screen)`：只读回看已完成步骤，未解锁步骤不可进入。
- [ ] 实现 `render(screen)`：切换 `[hidden]`、更新标题/步骤条/主按钮/上一步，并将焦点移至唯一 h1。
- [ ] 实现桌面竖向步骤栏与移动端横向步骤条，已完成步骤可点击回看。

### Task 3: 实现上传入口框架、质检和白底确认

**Files:**
- Modify: `shotone/index.html`

**Interfaces:**
- Consumes: Task 2 状态机
- Produces: `useSampleImage()`、`startQualityCheck()`、`generateWhiteBackground()`、`acceptWhiteBackground()`

- [ ] 保留上传、拖拽、粘贴和拍照入口的视觉框架，但不绑定真实文件处理；示例按钮使用内置占位图进入质检。
- [ ] 实现 2.2s 质检骨架，轮播「检查清晰度…」「检查主体完整性…」，结果区 `aria-live="polite"`。
- [ ] 实现 pass/reject/soft_warn 三种结论与五项指标进度；提供演示结论切换便于验收。
- [ ] 实现原图/白底对比、桌面 hover/长按、移动分隔拖动、双指缩放和调留白。
- [ ] 实现重生成次数提示：第二次起 toast 提示将扣积分。

### Task 4: 实现三视图与资料表单

**Files:**
- Modify: `shotone/index.html`

**Interfaces:**
- Consumes: Task 3 白底结果
- Produces: `regenerateView(index)`、`autoDraft()`、`validateField(name)`、`submitProductInfo()`

- [ ] 实现正/侧/俯三卡片，独立重生成与「AI 推测」徽标，支持跳过单图运镜。
- [ ] 实现必填 4 项、建议 6 项、选填 4 项三组折叠表单。
- [ ] 实现数字字段 `inputmode="numeric"`、实时校验、字段级错误、textarea 自动增高。
- [ ] 实现 AI 一键起草逐字段填入、淡黄底、采纳/改一下操作。
- [ ] 实现禁用词命中标红，并在窄屏将实时预览移到表单底部；功能浏览模式下允许跳过必填项，不提交真实资料。

### Task 5: 实现风格、分镜与渲染

**Files:**
- Modify: `shotone/index.html`

**Interfaces:**
- Consumes: Task 4 校验通过的完整状态
- Produces: `selectStyle(key)`、`setSegment(name,value)`、`openShotEditor(index)`、`startRender()`、`failRender()`、`retryRender()`

- [ ] 实现至少 4 张风格卡、3 秒预览占位和 2 列/1 列响应式网格。
- [ ] 实现时长、比例、音乐、字幕、配音分段控件；窄屏局部横向滚动与首尾渐隐。
- [ ] 实现 8 帧分镜板：1024+ 4 列、640–1023 3 列、<640 2 列；点击帧弹层改字幕。
- [ ] 实现脚本列表：镜头号、时长、画面、字幕、转场。
- [ ] 实现整体与分镜头进度、预计剩余时间、aria-live、模拟失败和重试路径。

### Task 6: 实现结果页、下载与交互收尾

**Files:**
- Modify: `shotone/index.html`

**Interfaces:**
- Consumes: Task 5 完成状态
- Produces: `togglePlayback()`、`downloadVideo()`、`downloadAsset(id)`、`restartVersion()`、`openShotRegenerate(index)`

- [ ] 实现 9:16 播放器容器、播放/暂停和 object-fit:contain。
- [ ] 实现下载、再来一版、逐镜头重生成入口。
- [ ] 实现白底图与三视图单张下载；视频下载生成明确标注的演示占位文件。
- [ ] 实现统一顶部 toast、弹层焦点约束、Esc 关闭与背景点击关闭。
- [ ] 实现 visualViewport 键盘弹起隐藏移动底部条、失焦恢复。
- [ ] 实现 prefers-reduced-motion 降级和 X5 兼容回退。

### Task 7: 多尺寸与离线验收

**Files:**
- Test: `shotone/index.html`
- Modify: `shotone/index.html`（仅修复发现的问题）

**Interfaces:**
- Consumes: Task 1–6 完整原型
- Produces: 自检记录与最终交付

- [ ] 验证 320、375、768、1024、1440、1920 宽度无横向滚动，内容无裁切。
- [ ] 验证横屏手机 667×375 与折叠屏分屏 540×720 可完整操作。
- [ ] 验证固定元素安全区、底部操作条 padding、键盘弹起行为。
- [ ] 验证所有可点元素 ≥44px，input/textarea ≥16px，focus-visible 可见。
- [ ] 验证无外部网络请求，断网打开可完成 9 屏流程。
- [ ] 运行静态断言与浏览器控制台检查，修复所有阻断问题。

---

## M3E 设计稿

[SHOTONE M3E Canvas 设计稿](https://lnkiai.github.io/m3e-canvas/#docz=vVhbTxtJFv4rVj0bjd2AY_yWHY200V5mtbNvO5FVtsu4Rbu7t7qNYSMkO-HmYAcSIAm3BEK8ZshyCUvAwQak_Su4qpun_IVVdTXussGGSVbzgtpNVdd3vjrnO5dHwJRNBYEI-On3P_7txz__4GtUc2TljE7PWYUp4AcxLKMkiABSWqQvpxq1o0Z1h-Yq5LhMJo7Jm5nGSYXM58ncc7JX_1JfblSfNurrF7k83Sherr0jx-XG6SqZ3b_I5S83n9H1eqP6zKrN0zerF7nHwA-SGKbZ6XpKUxHwA12BZlLDaRABWRRjL6CCTBP9AY2CCIgpGbbITCG26RFIQDwEIkmoGMgPYpqZ-pOWQEbzTVxTTQwNE0SAYUI1AXEC-IGRgjo7EmsZNYHYm6SmOmtGDROlgR-gtJ6ChvxPlGh-Kq2ZsqaKHxpzwRsg8vdHQE6ACMjoigbZB1VuVCDo43y4JK2cAT8YAZGAH4w6f1XNZOvowh4t5q3Hn8lUjVE385LOnF7k8tbBa_vwkLwoWjP_tj7M0JmSNVEhE2Uyu8nZU5A6aKZAJBgIBMb8LoqshocMHcaRAKTf13YfHEjfgHQFJQsiQSkc8IMUiIQDHjapL6CP-OhO-XL7PV2fvcjlSf0zzVUa1Ropnlzk8r0SW2CYcnxo1Ed239BXR5fvxu3KNIPYBGWYo4oIKORruoNdGafrdQ4oGL4ntZFjbY-Tj7OktEimX_E9pLTxpV4k05N09xN9VmnUjsjH3OWTLbq1Teae09oyebrVxk9Q8vjByMgopoBlwMe9nfslByL1hvragAxEgiEffbFDF87I0hbZLdLFQ_r6zHp_8qVebFRL9maeTE-1HSwFAmMP_WAQaxld9JSeGMRtzgBHZANEwAjwA9lE6ZbVUNf5hiFZZW9MTb-v679zXikwhhQvgNn2uOOqEGMtG43B-JD7TgIRkEKKDvxgGGIZOl6flBUFJcDYwyZBmR4da4MYGYZ7KSEHYjAodQepyCoSQfLff_G-dYW0CVHNKMoNWNgrFumRYLAFFpeqFkwhj7jRmzClggJpaMQUUDChE0LzS71oLbyl03O-3oDPqrxoKiATAhDplZjCKAkQMXEG3WKAgNnIxDoiCPq-8w34_nt8g0rwQ4N9V4e6MtT9VJGrBNb0Fqqke7dcX0wb8ZDyH1dAuSI18ZHpfft86XKq-LNKp19y3brMFejML2TljJN25YKJRFRPaaYWhYqJsApNdJPzNUlmAsQeJRCR2NWy_zP1yOAkjKPvNdWEsorwH7Us8AMY55r8CJham-6ZGKqG7Ep2EiYQGGthh29t9e_-_lsIisM0wlDgKGOamtpCExNoz3pueXObZ7aWMVlweIYHw5IYftBweOp0jpsX2rhm2Q6pZvRqt3ec63beUSIVaASmdQW1chHqDXXnYlDTEh7COM-sV_hI-dT14oyua9iU1UEn3mqN03mumyy5LZ2Sk8WLXN4--2zVX9PqBF3aF6xJofhQNC7juIJu5a7pNMH-ENPrB2k4iHikCpbGYBfIx7s3QCazJTJRYCl5a8P6z9OLXJ4bYb_7wNVewAvVOFK-Cal3K9keDGXlWo7uLHTZHkUb1DoKjZcaOBDpq8Qs26PCYe8MFQ7_laO8u64zs34Y0aFTeLmHu4SEWNFhwphrFWe1WVF5os2UkmOKu9EdN6OOtwjL7MMtupkTl8kO0UIMOe4nrhiWUTYqq9GWpNqoFuzKJHMNYSVKyGbUqQqEEz-N05dL4iq3chXW8PJFXDOI5USUHSy64vTk5eKquCqtDcvid2j1gL6dbzlLgaNesDRt5AUNK0AMpKC4yUjva_Ez8ypL3Ottd7Mb4j57p0Kk_yqt2RtlMjHB04bLT_fiJK1hFB1G2LylQsn2pKGsusD7r5cnN0ZIl1LA3v3Fd_-Bj64c0qnHjdN1a3mco_YyU9_XRQyUu-j4_Qes27pc2LU_HdulgkBOhmXMLDK0dJuSaypUhDAOiJKB_pGRMeqicecTZOND43yD5veuibPbxpWsyj6vSHJktmzvrZESS_DsFV2vkvMndG3OPtxiv62VXbo-1Tg5sc7ee9BZbHRXwVCfl-R7eadxk15nezSdJWnH3g4G1U7s3d2bDeJdBdk_IXtVhvby3apdOGBPZPWELu05T_N5q1C095_QXMUxunZM1-uObf_KWwtb9l7JM8zMqLckItEwqZthSU0zEe7iGI3qTKOaozvlL_VlXli50tEWPkkNZzklHUsq5iNi4OgYuXrDsn2fFLhb8Ljbetwb6HAfQvfXwcFWzhrVZ-R0nhRKXBHIXJHulD3DhmVDjsmKbI62WIUUNAxNsVSUPLL7Q9fI9kw2vFZL7C47i5zx23ZbRktbEw6H73IhRjc14x7D-xe6v2AfbnmsBb5GxoyuXUzoSu6vd_Tf2MUYPSw_tjEjSV0rIcNx0WBHH6Vv8tZujm4u05nStXJvYoZMH7ERx-cDMpVjRep2nkydcM37mtq0paHpDQiWMVhSR5T21LY1fsT60cNaO0r6doG8KNJXZTJRYNO01bdk903j9Nxa2OLS5gHNxqJGRlVHvwVkb2cqV7fpWtmqPKdPc9eonDy2CwdkokBOPzKQB2dkb9KpR8Y9eGmU1vCvBCd6B08QRpuDDPTdEjq8FvLMav5uGvbq6HLxHAjlaLNj72ejAScyrl7xaUFbkRVs2mjEUyiR6eQngjEqj6o7pYR347S-4NaJvz4l9IZFGrGnj-LQq7M-4v-jPhopiG-cCLQAFARS6r13p3IPd538OBVey5yHHB-Q_Y9WbfsbpRJ3lcoBb-AzY5-esuFJrWLVdmhh3trc-nbBxD2sEUC4jStJ6ut-oUYcI6R2mv60Dj5_Vvmj7zsfXX5M8oIHtnYhd5ry9Ie9KY-sDiNsoJ_4sKfVrpaBTdOwsBTublhCy6puB9klsJyrmGsZpggbO9ohDm1wDxzkLUmnc8hkiaVG9WcVZj2zsEoiZGRun061EKGYSCznYuBYNeRjburo5hbh-t0bY4UT9qVnDfKvHBrdsNkdo9N5OvrnD3PnqSmJBCOarrjTnfU9WD4hvrt4dj_AA)
