# 慧达 v2.2

发布日期：2026-07-01

## 版本概览

`v2.2` 是一次面向 **生产迁移、服务器部署与交付文档补齐** 的版本更新。功能主体延续 `v2.1`，本次重点不是调整访谈核心链路，而是把项目从本地或旧容器平台迁移到核云 / Ubuntu VPS 的流程补齐，让部署、备份、恢复、域名切换和验收更清晰、更可重复。

这次版本的关键词是：

- 迁移更清晰：补齐从 ClawCloud 到核云服务器的完整操作文档
- 部署更稳定：新增 Docker Compose + Caddy 的生产部署模板
- 数据更安全：补齐备份、恢复、恢复前留档和 SQLite 完整性检查
- 版本更一致：README、部署模板和镜像标签统一到 `v2.2`

## 本次更新

### 1. 新增核云 / Ubuntu VPS 迁移文档

- 新增 `DEPLOY_HECLOUD.md`
- 覆盖服务器初始化、部署文件上传、空实例预检、数据备份、数据恢复、Cloudflare DNS 切换、HTTPS 验收和回滚方案
- 明确迁移时必须复用原 `AUTH_SECRET`，避免后台保存过的集成密钥无法解密
- 补充 SSH 异常、Docker Desktop 本地不可用等迁移过程中的常见处理建议

### 2. 新增 Docker Compose + Caddy 部署模板

- 新增 `deploy/hecloud/compose.yml`
- 默认镜像更新为 `ghcr.io/tim0085/grassroots-research-assistant:v2.2`
- 新增 `Caddyfile.ip` 和 `Caddyfile.domain`
- 支持先通过服务器 IP 预检，再切换到正式 HTTPS 域名
- SQLite 数据目录和上传目录通过宿主机卷持久化，避免容器重建导致数据丢失

### 3. 新增备份、恢复与域名切换脚本

- 新增 `setup-ubuntu.sh`，用于初始化 Ubuntu 服务器并安装 Docker、Docker Compose、UFW、SQLite 检查工具等依赖
- 新增 `backup-clawcloud.sh`，用于从旧容器环境打包 `/app/data` 与 `/app/public/uploads`
- 新增 `restore-backup.sh`，用于在核云服务器恢复数据库和上传文件，并在恢复前自动留存旧数据
- 新增 `switch-to-domain.sh`，用于把 Caddy 从 IP 预检配置切换到正式域名配置

### 4. README 与版本口径同步

- README 当前文档适配版本更新为 `v2.2`
- README 新增 `v2.2` 版本亮点
- 版本文档索引更新为：
  - 当前版本说明：`RELEASE_NOTES_v2.2.md`
  - 上一版说明：`RELEASE_NOTES_v2.1.md`

## 技术验证

本次版本发布前执行以下验证：

- `npm run test`
- `npm run lint`
- `npx tsc --noEmit`
- `npm run build`
- `docker build -t ghcr.io/tim0085/grassroots-research-assistant:v2.2 .`

## 发布信息

- Git Tag：`v2.2`
- Release 标题：`慧达 v2.2`
- Release 文案文件：`RELEASE_NOTES_v2.2.md`
- Release 附件：`v2.2-Grassroots-Research-Assistant-package.zip`
- Docker 镜像：`ghcr.io/tim0085/grassroots-research-assistant:v2.2`

## v2.2 结语

`v2.2` 让慧达从“功能已稳定的 v2.1”继续向“可迁移、可恢复、可上线维护”的交付状态推进。它不改变访谈核心链路，但补齐了正式部署中最容易出错的服务器初始化、数据迁移、持久化、域名切换和回滚说明。
