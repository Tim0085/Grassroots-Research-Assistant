# 慧达

> 智慧调研，随时可达    
> 当前文档适配版本：`v2.2`

`慧达`（仓库代号仍为 `Grassroots Research Assistant`）是一套面向深度访谈、用户研究、公益与基层调研场景的 AI 访谈平台。  
系统围绕“项目设计 → 分享分发 → 受访者作答 → AI 追问 → 会话分析 → 数据导出”构建，同时支持工作空间隔离、成员协作、公开分享访谈、项目级与单会话级导出，以及后台管理与集成配置。

---

## 目录

- [产品简介](#产品简介)
- [v2.2 版本亮点](#v22-版本亮点)
- [v2.1 版本亮点](#v21-版本亮点)
- [核心能力](#核心能力)
- [技术栈](#技术栈)
- [项目结构](#项目结构)
- [快速开始](#快速开始)
- [环境变量](#环境变量)
- [常用命令](#常用命令)
- [权限与工作空间模型](#权限与工作空间模型)
- [导出与数据存储](#导出与数据存储)
- [部署说明](#部署说明)
- [打包与发布](#打包与发布)
- [版本文档](#版本文档)
- [License](#license)

---

## 产品简介

`慧达` 适合以下工作：

- 用户研究、产品体验研究、服务体验研究
- 半结构化访谈、引导式问卷访谈、公开链接调研
- 公益、基层、乡村、社区、组织内部调研
- 需要通过公开分享链接快速分发、统一回收、集中分析与导出的团队

系统分为两端：

- **研究者后台**：创建项目、设计问题、管理分享链接、查看访谈记录、分析结果、导出数据
- **受访者前台**：通过 `/i/[shareCode]` 公开链接进入访谈，填写基础信息并逐题作答

---

## v2.2 版本亮点

`v2.2` 是一次面向 **生产迁移、服务器部署与交付文档补齐** 的版本更新。功能主体延续 `v2.1`，本次重点放在把项目从本地或旧容器平台更稳地迁移到核云 / Ubuntu VPS，并补齐 Docker Compose、Caddy、备份恢复和验收说明。

### 1. 核云 / Ubuntu VPS 迁移文档
- 新增 `DEPLOY_HECLOUD.md`，整理从 ClawCloud 迁移到核云服务器的完整步骤
- 覆盖服务器初始化、文件上传、空实例预检、数据备份、恢复、DNS 切换、HTTPS 验收和回滚方案
- 明确迁移时必须保留原 `AUTH_SECRET`，避免后台集成密钥无法解密

### 2. Docker Compose + Caddy 部署模板
- 新增 `deploy/hecloud/compose.yml`，默认镜像指向 `ghcr.io/tim0085/grassroots-research-assistant:v2.2`
- 新增 IP 访问和正式域名两套 `Caddyfile`，便于先用服务器 IP 预检，再切换到 HTTPS 域名
- 上传目录和 SQLite 数据库目录均通过宿主机卷持久化，避免容器重建导致数据丢失

### 3. 备份、恢复与域名切换脚本
- 新增 Ubuntu 初始化脚本，自动安装 Docker、Docker Compose、UFW、SQLite 检查工具等依赖
- 新增 ClawCloud 备份脚本，打包 `/app/data` 与 `/app/public/uploads`
- 新增核云恢复脚本，恢复前自动备份旧数据，并执行 SQLite 完整性检查
- 新增域名切换脚本，将 Caddy 从 IP 访问切换到 `https://app.gantim.pw`

### 4. 文档口径同步
- README 当前版本更新为 `v2.2`
- 版本文档新增 `RELEASE_NOTES_v2.2.md`
- 部署模板中的默认镜像版本同步为 `v2.2`

---

## v2.1 版本亮点

`v2.1` 的重点是 **后台壳层重构、首页层级收敛、导航与工作空间上下文优化、整体界面一致性提升**。

### 1. 首页更聚焦
- 首页只保留主任务入口，减少后台入口抢占注意力
- Hero 区明确承担“搜索项目 / 切换工作空间 / 开始新项目”的主控制职责
- 项目卡层级与底部动作节奏继续收口，浏览与继续执行更顺手

### 2. 顶部栏更统一
- 首页与内页共享更稳定的导航轨道与顶部布局规则
- 修复导航项偏移、重叠、视觉起点不一致等问题
- 内页顶部上下文支持显示 **工作空间 + 用户名 + 权限**

### 3. 工作空间上下文更自然
- 工作空间切换器缩小一档，减少表单感与占位压力
- 顶部上下文不再只有角色，而是同时展示用户名与权限
- 中屏与小屏下的换行与信息排列继续优化

### 4. 分享 / 分析 / 工作台继续收敛
- 继续削弱过强的装饰性视觉残留，回到更克制的产品语言
- 修复分享区、报告区、统计区的粘连感、错位感与蓝线残留问题
- 项目工作台、分享页、分析页的卡片、边框、阴影与留白进一步统一

### 5. 延续 v2.0 的访谈链路成果
- 保留 `v2.0` 中已经完成的 live 链路提速、追问去重、结束页优化
- 继续沿用 `DialogModal`、可访问 tabs、管理页小屏列表 + 抽屉等改造成果

---

## 核心能力

### 1. 项目与问题设计
- 创建草稿项目、发布项目、编辑项目
- 配置研究目标、访谈背景、系统提示词、AI 提示
- 支持 `开放题 / 单选题 / 多选题`
- 支持问题图片、AI 提示、受访者基础字段配置
- 支持在问题弹窗中“在上方插入问题 / 在下方插入问题”
- 支持通过拖拽手柄调整问题顺序

### 2. 分享与受访者访谈
- 为项目生成公开分享链接
- 支持链接启停、有效期、最大会话数限制
- 受访者无需后台账号即可进入访谈
- 开放题支持文字与语音输入
- 支持题目播报、重播、实时转写与会话续接

### 3. AI 访谈与分析
- 基于项目提示词对主问题做更自然的口语化改写
- 根据受访者回答触发 AI 追问
- 对 live 链路做了时延压缩与并行预取优化
- 增加重复追问守卫，减少“换个说法重问主问题”的伪追问
- 支持摘要、标签、问题摘要与分析视图

### 4. 数据导出
- **项目级导出**：支持 `CSV / Excel`
- **单会话导出**：支持 `Excel / JSON`
- 覆盖基础信息、逐轮问答、摘要、标签、音频地址等内容
- 当前版本已支持导出受访者 `IP 地址`

### 5. 管理后台
- 用户注册、登录、停用与角色管理
- 工作空间创建、归档、切换与成员管理
- 管理员用户页与成员页支持移动端列表 + 抽屉
- AI / 语音集成配置管理
- 系统信息页与部署辅助文档

---

## 技术栈

- **框架**：`Next.js 16.1.6`
- **UI**：`React 19.2.3`
- **语言**：`TypeScript`
- **数据库 / ORM**：`Prisma 6.16.0` + `SQLite`
- **拖拽排序**：`@dnd-kit/core`、`@dnd-kit/sortable`
- **校验**：`zod`
- **导出**：`xlsx`
- **鉴权**：Cookie Session + `jose`
- **测试**：`Vitest`
- **Lint**：`ESLint`
- **语音能力**：腾讯云语音 SDK

---

## 项目结构

```text
.
├─ prisma/                 Prisma schema 与本地 SQLite 数据库
├─ public/                 静态资源与上传目录
├─ scripts/                打包、发布、密钥生成等脚本
├─ src/
│  ├─ app/                 Next.js App Router 页面与 API 路由
│  ├─ components/          前端组件
│  └─ lib/                 鉴权、工作空间、导出、AI、访谈链路等逻辑
├─ DEPLOY_CLAWCLOUD.md     ClawCloud 部署说明
├─ Dockerfile              Docker 构建文件
├─ .env.example            环境变量模板
└─ RELEASE_NOTES_*.md      各版本发布说明
```

---

## 快速开始

### 1. 环境要求

- `Node.js 20+`
- `npm`

### 2. 安装依赖

```bash
npm install
```

### 3. 配置环境变量

复制模板文件：

```bash
cp .env.example .env
```

Windows PowerShell：

```powershell
Copy-Item .env.example .env
```

如需生成安全的认证密钥：

```bash
npm run auth:secret
```

### 4. 初始化数据库

```bash
npm run db:generate
npm run db:push
```

### 5. 启动开发环境

```bash
npm run dev
```

默认访问地址：

- 应用主页：`http://localhost:3000`

### 6. 首次使用建议

首次注册的用户通常会作为系统的首个管理员使用。完成登录后，建议按以下顺序体验：

1. 进入 `/projects`
2. 创建一个测试项目
3. 生成分享链接
4. 用 `/i/[shareCode]` 跑一轮访谈
5. 回到工作台查看记录、分析并导出

---

## 环境变量

以下变量来自 `.env.example`：

| 变量名 | 用途 | 必填 |
| --- | --- | --- |
| `DATABASE_URL` | Prisma 数据库连接，默认使用本地 SQLite | 是 |
| `AUTH_SECRET` | 登录鉴权密钥 | 是 |
| `NEXT_PUBLIC_APP_URL` | 应用公开访问地址 | 是 |
| `DOUBAO_API_KEY` | 豆包 / 火山引擎模型 Key | 否 |
| `DOUBAO_BASE_URL` | 豆包接口地址 | 否 |
| `DOUBAO_MODEL` | 豆包模型名 | 否 |
| `TENCENT_SPEECH_APP_ID` | 腾讯云语音 App ID | 否 |
| `TENCENT_SPEECH_SECRET_ID` | 腾讯云语音 Secret ID | 否 |
| `TENCENT_SPEECH_SECRET_KEY` | 腾讯云语音 Secret Key | 否 |
| `TENCENT_SPEECH_REGION` | 腾讯云区域，默认 `ap-shanghai` | 否 |
| `TENCENT_SPEECH_ASR_ENGINE_MODEL` | 实时语音识别模型 | 否 |
| `TENCENT_SPEECH_TTS_VOICE_TYPE` | TTS 发音人 | 否 |
| `TENCENT_SPEECH_TTS_SPEED` | TTS 语速 | 否 |
| `TENCENT_SPEECH_TTS_SAMPLE_RATE` | TTS 采样率 | 否 |

### 最低可运行配置

如果只想先本地跑通基础流程，至少需要：

- `DATABASE_URL`
- `AUTH_SECRET`
- `NEXT_PUBLIC_APP_URL`

如需完整体验 AI 改写 / 追问、语音播报 / 转写，请继续配置豆包与腾讯云语音。

---

## 常用命令

```bash
npm run dev
npm run build
npm run start
npm run lint
npm run db:generate
npm run db:push
npm run test
```

| 命令 | 说明 |
| --- | --- |
| `npm run dev` | 启动开发服务器 |
| `npm run build` | 构建生产版本 |
| `npm run start` | 启动生产服务 |
| `npm run lint` | 执行代码检查 |
| `npm run db:generate` | 生成 Prisma Client |
| `npm run db:push` | 同步 Prisma 模型到数据库 |
| `npm run test` | 运行测试 |
| `npm run auth:secret` | 生成认证密钥 |

---

## 权限与工作空间模型

当前版本采用 **全局角色 + 工作空间角色** 的双层权限设计。

### 全局角色

- `ADMIN`
  - 查看所有工作空间与项目
  - 管理全局用户角色
  - 管理工作空间
  - 可切换到“全部工作空间”视图

- `MEMBER`
  - 非全局管理员
  - 具体权限取决于其所在工作空间中的成员角色

### 工作空间角色

- `LEAD`
  - 管理当前工作空间成员
  - 通过邮箱把已注册用户加入工作空间
  - 移除本空间成员

- `MEMBER`
  - 访问自己加入的工作空间
  - 在可访问空间内创建、编辑、发布、导出与管理项目

### 隔离规则

- 每个项目只属于一个工作空间
- 不同工作空间之间的项目、成员、会话默认隔离
- 管理员可切换到 `全部工作空间` 视图

---

## 导出与数据存储

### 导出能力

- 项目级：`CSV / Excel`
- 单会话：`Excel / JSON`
- 支持导出基础信息、会话摘要、逐轮问答、音频、标签、问题摘要等内容
- 当前版本支持导出受访者 `IP 地址`

### 默认本地数据

- 开发环境默认数据库文件：`prisma/dev.db`
- 上传目录通常位于：`public/uploads`

> 建议不要把真实生产数据直接长期保存在本地开发库中。

---

## 部署说明

### 本地 / 服务器运行

生产模式基本流程：

```bash
npm install
npm run db:generate
npm run db:push
npm run build
npm run start
```

### Docker

仓库已内置 `Dockerfile` 与 `docker-entrypoint.sh`，适合单实例部署。  
容器默认使用：

- `/app/data`：SQLite 数据目录
- `/app/public/uploads`：上传目录

### ClawCloud

如果你计划部署到 ClawCloud，请直接查看：

- `DEPLOY_CLAWCLOUD.md`

---

## 打包与发布

仓库已内置 PowerShell 脚本：

- `scripts/create-package.ps1`：生成版本备份压缩包
- `scripts/publish-github-release.ps1`：发布 GitHub Release

### 常见发版动作

- 生成备份包：输出 `vX.Y-Grassroots-Research-Assistant-package.zip`
- 编写发布说明：`RELEASE_NOTES_vX.Y.md`
- 打 Git 标签：如 `v2.2`
- 创建 GitHub Release 并上传备份附件

---

## 版本文档

- 当前版本说明：`RELEASE_NOTES_v2.2.md`
- 上一版说明：`RELEASE_NOTES_v2.1.md`

---

## License

本仓库当前附带 `LICENSE` 文件；如需对外分发或商用，请先根据你的实际授权策略确认使用范围。
