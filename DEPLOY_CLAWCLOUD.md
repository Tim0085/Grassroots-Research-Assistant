# ClawCloud 部署说明

本文档适用于当前仓库的单实例部署方式：`Next.js + Prisma + SQLite + 本地上传目录`。

## 1. 部署前准备

- 已安装 `Docker Desktop`
- 已登录镜像仓库（`Docker Hub` 或 `GHCR`）
- 已准备 ClawCloud 账号
- 已拥有可配置 DNS 的域名

当前项目在容器中建议使用以下持久化目录：

- `/app/data`：SQLite 数据库文件
- `/app/public/uploads`：录音与题目图片上传目录

## 2. 生成 `AUTH_SECRET`

在仓库根目录执行：

```powershell
npm run auth:secret
```

把输出结果保存下来，后续部署环境中必须保持一致。

## 3. 本地构建镜像

### 3.1 Docker Hub

```powershell
docker build -t <dockerhub-username>/grassroots-research-assistant:latest .
docker push <dockerhub-username>/grassroots-research-assistant:latest
```

### 3.2 GitHub Container Registry

先创建一个具备 `write:packages` 权限的 GitHub Personal Access Token，然后执行：

```powershell
echo <github-pat> | docker login ghcr.io -u <github-username> --password-stdin
docker build -t ghcr.io/<github-username>/grassroots-research-assistant:latest .
docker push ghcr.io/<github-username>/grassroots-research-assistant:latest
```

## 4. 本地容器验证

```powershell
docker run --rm -p 3000:3000 `
  -e AUTH_SECRET=<替换成你的随机密钥> `
  -e NEXT_PUBLIC_APP_URL=http://localhost:3000 `
  -v ${PWD}/.docker-data:/app/data `
  -v ${PWD}/.docker-uploads:/app/public/uploads `
  grassroots-research-assistant:latest
```

如果你本地测试时使用的是仓库镜像名而不是默认名，请把最后一行镜像名改成你实际 `docker build -t` 使用的名称。

首次启动时，容器入口脚本会自动执行：

- 创建数据库和上传目录
- 运行 `prisma db push`
- 启动 `next start`

## 5. ClawCloud 页面填写建议

### 5.1 基本信息

- `Application Name`：`grassroots-research-assistant`
- `Image`：
  - 用公开镜像选 `Public`
  - 用私有镜像选 `Private`
- `Image Name`：
  - Docker Hub：`docker.io/<dockerhub-username>/grassroots-research-assistant:latest`
  - GHCR：`ghcr.io/<github-username>/grassroots-research-assistant:latest`

### 5.2 Usage

- `Fixed`
- `Replicas`：`1`
- `CPU`：`0.5` 或 `1`
- `Memory`：`1G`

不要启用多副本或自动扩缩容，因为当前版本仍基于 SQLite 与本地磁盘。

### 5.3 Network

- `Container Port`：`3000`
- `Public Access`：开启

### 5.4 Advanced Configuration

- `Command`：留空
- `Arguments`：留空

### 5.5 Environment Variables

至少添加：

```env
DATABASE_URL=file:/app/data/dev.db
AUTH_SECRET=<替换成你的随机密钥>
NEXT_PUBLIC_APP_URL=https://research.gantim.pw
```

可选的 AI / 语音环境变量可先不填，首次部署成功后再通过后台配置：

- `/admin/settings/integrations`

### 5.6 Local Storage

至少添加两条本地挂载：

- `/app/data`
- `/app/public/uploads`

## 6. 域名绑定建议

推荐使用二级域名：

- `research.gantim.pw`

在 ClawCloud 获得公网访问地址后：

1. 在实际生效的 DNS 提供商中添加 `CNAME`
2. 主机记录填 `research`
3. 记录值填 ClawCloud 分配的公网域名
4. 回到 ClawCloud 绑定 `research.gantim.pw`
5. 等待 HTTPS 证书签发完成

注意：如果域名当前权威 NS 指向 `Cloudflare`，就必须在 `Cloudflare` 中加记录；在阿里云 DNS 控制台中添加不会生效。

## 7. 部署后初始化

部署成功后，按以下顺序验证：

1. 打开站点首页
2. 访问 `/register`
3. 注册第一个管理员账号
4. 登录后进入 `/projects`
5. 新建测试项目
6. 生成分享链接并访问一次
7. 如需语音能力，再进入 `/admin/settings/integrations` 配置豆包与腾讯云
