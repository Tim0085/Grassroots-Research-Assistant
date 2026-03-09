# AI 访谈调研平台（本地演示版）

这个项目是一套本地可演示的 AI 访谈调研系统，基于 `Next.js + TypeScript + Prisma + SQLite` 构建。

它面向的使用场景是：
- 研究员在后台创建访谈项目
- 配置访谈背景、主问题、受访者基础信息字段
- 生成匿名分享链接
- 受访者通过手机或电脑完成文字 / 语音访谈
- 研究员在项目详情页查看会话、报告和导出结果

---

## 1. 当前已具备的能力

### 研究员后台
- 注册 / 登录
- 项目列表与项目工作台
- 新建项目、保存草稿、发布项目
- 可视化 API 配置（豆包 / 讯飞 IAT）
- 用户管理与系统信息页

### 项目配置
- 研究目标
- 访谈背景 / 系统提示词
- 开场说明、同意提示、结束语
- 受访者基础信息字段
- 问题类型：开放题 / 单选题 / 多选题
- 问题图片上传
- 问题批量新增（每行一个问题）

### 受访者访谈
- 匿名分享链接访问
- 文字输入
- 浏览器录音上传
- 讯飞 IAT 转写
- AI 追问状态机
- 访谈进度自动保存

### 分析与导出
- 项目统计
- 会话列表
- 项目报告快照
- PDF 导出
- CSV / Excel 导出

---

## 2. 技术栈

- 前端 / 全栈：`Next.js`
- 语言：`TypeScript`
- ORM / 数据库：`Prisma + SQLite`
- 认证：Cookie 登录态
- 语音识别：讯飞 IAT WebSocket
- 大模型追问：豆包
- PDF 生成：`pdfkit`

---

## 3. 环境准备

建议使用：
- Node.js 18+
- npm
- Windows 系统（如果需要导出中文 PDF，建议系统存在 `simhei.ttf` 或 `msyh.ttf` 等中文字体）

---

## 4. 首次启动步骤

### 4.1 安装依赖

```bash
npm install
```

### 4.2 准备 `.env`

复制示例文件：

```bash
copy .env.example .env
```

### 4.3 初始化数据库

```bash
npm run db:generate
npm run db:push
```

### 4.4 启动开发服务

```bash
npm run dev
```

默认访问：
- `http://localhost:3000`

---

## 5. 当前管理员账号

当前固定管理员账号：
- 邮箱：`gantim2@doai.codes`
- 用户名：`gantim2`
- 密码：`mxc200685`

---

## 6. 主要页面

- `/register`：注册页
- `/login`：登录页
- `/projects`：项目列表 / 工作台
- `/projects/new`：新建项目
- `/projects/[id]`：项目详情
- `/projects/[id]/share`：分享链接管理
- `/projects/[id]/analysis`：分析看板
- `/admin/users`：用户管理
- `/admin/settings/integrations`：API 配置
- `/admin/system`：系统信息
- `/i/[shareCode]`：受访者填写页
- `/i/[shareCode]/done`：访谈完成页

---

## 7. API 配置说明

### 7.1 配置入口

管理员在后台页面配置：
- `/admin/settings/integrations`

### 7.2 配置优先级

系统运行时的配置优先级：
1. 优先使用管理后台保存在数据库中的配置
2. 如果数据库未启用某个提供商，则回退到 `.env`

### 7.3 当前配置的提供商

- `DOUBAO`
- `XFYUN_ASR`（即讯飞 IAT）

---

## 8. 本地数据存储位置

### 8.1 主数据库
- `prisma/dev.db`

其中保存：
- 用户账号
- 角色与启用状态
- 草稿与已发布项目
- 问题配置
- 分享链接
- 访谈会话
- 分析快照
- API 配置

### 8.2 录音文件
- `public/uploads/audio`

### 8.3 问题图片
- `public/uploads/questions`

### 8.4 浏览器存储
- `localStorage`：受访者续答 token
- `Cookie`：研究员登录态

---

## 9. PDF 导出说明

PDF 导出路由：
- `/api/interview/sessions/[id]/pdf`

当前 PDF 导出会优先尝试读取 Windows 中文字体：
- `C:/Windows/Fonts/simhei.ttf`
- `C:/Windows/Fonts/msyh.ttf`
- `C:/Windows/Fonts/simkai.ttf`

如果你点击 PDF 仍然失败，优先排查：
- 对应会话是否真实存在
- 当前是否已登录
- 系统字体文件是否可被 Node.js 读取

---

## 10. 常见问题排查

### 10.1 网页出现问号 / 乱码
通常表示某些中文字符串已在源码中被错写，不是浏览器编码问题。

### 10.2 README 在终端中是乱码
PowerShell 可能因为代码页导致显示不正常，但文件本身仍可能是 UTF-8。
请优先在 VS Code 里查看。

### 10.3 返回项目列表点击无反应
新版已经统一修复为固定跳转到 `/projects`。

### 10.4 重算分析快照后布局溢出
如果是旧 CSS / JS 资源缓存导致，请使用 `Ctrl + F5` 强制刷新。

---

## 11. 开发与校验命令

```bash
npm run dev
npm run build
npm run start
npm run lint
npm test
```

当前项目已能通过：
- `npm run build`
- `npm test`
- `npm run lint`

其中 `lint` 仍保留少量 `img` 优化 warning，不影响使用。
