# 核云迁移部署说明

本文档用于把当前项目从 ClawCloud（爪云）完整迁移到核云 Ubuntu VPS，并继续使用：

```text
https://app.gantim.pw
```

当前推荐架构：

- 核云服务器：Ubuntu 22.04 x64
- 应用运行：Docker Compose
- HTTPS：Caddy 自动签发证书
- 数据库：SQLite，本地持久化目录
- 上传文件：本地持久化目录

> 重要：迁移完成并验证前，不要删除爪云应用。

## 1. 核云面板先这样配置

核云服务器使用干净系统即可：

- 系统：`Ubuntu 22.04 x64`
- 不安装宝塔、Nginx 面板或其他一键运行环境
- 防火墙 / 安全组入站开放：
  - `22/tcp`
  - `80/tcp`
  - `443/tcp`
- 不要开放 `3000/tcp`

当前服务器信息：

```text
IP: 186.244.244.193
SSH 用户: root
SSH 端口: 22
```

## 2. 初始化核云服务器

在本地 PowerShell 进入项目根目录，然后执行：

```powershell
scp .\deploy\hecloud\setup-ubuntu.sh root@186.244.244.193:/tmp/setup-ubuntu.sh
ssh root@186.244.244.193 "bash /tmp/setup-ubuntu.sh"
```

如果提示输入密码，只在终端里输入，不要粘贴到聊天窗口。

成功后服务器会安装：

- Docker Engine
- Docker Compose 插件
- Caddy 运行所需端口规则
- SQLite 检查工具

### 如果本地 Docker Desktop 提示虚拟化不可用

这次迁移不依赖本地 Docker Desktop。只要本地能用 `ssh` 和 `scp`，就可以继续部署核云服务器。

如果你仍然想修复本地 Docker Desktop，请在 Windows 开始菜单里搜索 `PowerShell`，右键选择“以管理员身份运行”，然后执行：

```powershell
dism.exe /online /enable-feature /featurename:Microsoft-Windows-Subsystem-Linux /all /norestart
dism.exe /online /enable-feature /featurename:VirtualMachinePlatform /all /norestart
bcdedit /set hypervisorlaunchtype auto
wsl --update
wsl --set-default-version 2
shutdown /r /t 0
```

电脑重启后再打开 Docker Desktop。

如果仍然报 `Virtualization support not detected`：

1. 打开“任务管理器” → “性能” → “CPU”
2. 确认右下角 `虚拟化` 显示为 `已启用`
3. 打开 Docker Desktop 设置
4. 确认使用 `WSL 2 based engine`
5. 再执行一次：

```powershell
wsl --status
wsl -l -v
```

如果这里仍然异常，优先继续核云迁移，不要把时间卡在本地 Docker。核云服务器会自己安装 Docker。

### 如果 SSH 提示 `Connection closed by ... port 22`

这不是密码错误，而是服务器在登录认证前主动断开 SSH 连接。先在核云面板点击“重启”，等待 1 到 2 分钟后再试：

```powershell
ssh root@186.244.244.193
```

如果仍然断开，点击核云面板右上角的 `VNC`，用 `root` 和新密码登录服务器，在服务器里执行：

```bash
systemctl status ssh --no-pager
journalctl -u ssh -n 80 --no-pager
```

然后修复 root 密码登录：

```bash
cat >/etc/ssh/sshd_config.d/99-root-password-login.conf <<'EOF'
PermitRootLogin yes
PasswordAuthentication yes
KbdInteractiveAuthentication yes
UsePAM yes
EOF

sshd -t
systemctl restart ssh || systemctl restart sshd
```

回到本地 PowerShell 再试：

```powershell
ssh root@186.244.244.193
```

如果安全组已经绑定，并且本地仍然提示：

```text
Connection closed by 186.244.244.193 port 22
```

说明问题已经不在本地电脑，也不在安全组规则，而是核云当前系统镜像里的 SSH 服务没有正常响应。因为此时服务器还没有正式数据，推荐直接换一个系统镜像重装：

1. 点击核云面板 `重装系统`
2. 优先选择 `Ubuntu 20.04 x64` 或另一个可选的 Ubuntu LTS 镜像
3. 设置新的 root 密码
4. 等待重装完成并运行中
5. 本地执行：

```powershell
ssh-keygen -R 186.244.244.193
ssh root@186.244.244.193
```

如果换镜像后仍然不行，不要继续反复重装，直接提交工单：

```text
我的云服务器 186.244.244.193 重装系统后无法 SSH 登录。
安全组已放行 TCP 22/80/443，22 端口 TcpTestSucceeded=True，
但 ssh 和 ssh-keyscan 都在握手前被远端断开：
kex_exchange_identification: Connection closed by remote host
Connection closed by 186.244.244.193 port 22

请帮我检查宿主机网络、安全组绑定、系统镜像初始化、sshd 服务和 VNC 控制台。
```

## 3. 上传核云部署文件

继续在本地 PowerShell 执行：

```powershell
scp .\deploy\hecloud\compose.yml `
    .\deploy\hecloud\Caddyfile.ip `
    .\deploy\hecloud\Caddyfile.domain `
    .\deploy\hecloud\.env.example `
    .\deploy\hecloud\restore-backup.sh `
    .\deploy\hecloud\switch-to-domain.sh `
    root@186.244.244.193:/opt/grassroots-research-assistant/
```

进入服务器：

```powershell
ssh root@186.244.244.193
```

在服务器里执行：

```bash
cd /opt/grassroots-research-assistant
cp .env.example .env
cp Caddyfile.ip Caddyfile
nano .env
```

把 `.env` 里的这一项改成爪云正在使用的原值：

```env
AUTH_SECRET=replace-with-clawcloud-auth-secret
```

不要重新生成 `AUTH_SECRET`。它必须和爪云保持一致，否则后台里保存过的集成密钥可能无法解密。

确认这几项保持如下：

```env
APP_IMAGE=ghcr.io/tim0085/grassroots-research-assistant:v2.2
DATABASE_URL=file:/app/data/dev.db
NEXT_PUBLIC_APP_URL=https://app.gantim.pw
```

保存 `nano`：

- `Ctrl + O`
- 回车
- `Ctrl + X`

## 4. 先启动一个空实例做预检查

在服务器里执行：

```bash
cd /opt/grassroots-research-assistant
docker compose pull
docker compose up -d
docker compose ps
docker compose logs --tail=80 app
```

然后在浏览器打开：

```text
http://186.244.244.193
```

如果页面能打开，说明核云服务器、Docker、镜像和反向代理已经正常。

> 这个阶段是空数据预检查。真正数据会在下一步从爪云恢复。

## 5. 从爪云导出数据

需要导出两个目录：

- `/app/data`
- `/app/public/uploads`

优先在爪云应用的 Terminal / Console 里执行：

```sh
tar -czf /tmp/gra-backup.tgz -C /app data public/uploads
ls -lh /tmp/gra-backup.tgz
```

如果爪云不能直接下载 `/tmp/gra-backup.tgz`，就使用爪云文件管理器分别下载：

- `/app/data/dev.db`
- `/app/public/uploads`

更稳妥的做法是在导出前短暂停止爪云应用，或选择没人使用的时候导出，避免 SQLite 正在写入。

## 6. 上传并恢复数据到核云

假设你已经把爪云备份下载到本地项目根目录，文件名是：

```text
gra-backup.tgz
```

在本地 PowerShell 执行：

```powershell
scp .\gra-backup.tgz root@186.244.244.193:/opt/grassroots-research-assistant/gra-backup.tgz
ssh root@186.244.244.193 "cd /opt/grassroots-research-assistant && bash restore-backup.sh gra-backup.tgz"
```

恢复脚本会自动做这些事：

- 停止核云上的 app 容器
- 备份恢复前已有的 `data` 和 `uploads`
- 解压爪云备份
- 恢复 SQLite 数据库
- 恢复上传文件
- 执行 SQLite 完整性检查
- 重新启动 Docker Compose

恢复后检查：

```powershell
ssh root@186.244.244.193 "cd /opt/grassroots-research-assistant && docker compose ps && docker compose logs --tail=80 app"
```

再次打开：

```text
http://186.244.244.193
```

这个阶段只确认页面能打开、日志没有明显报错即可。生产环境登录 Cookie 需要 HTTPS，正式登录验收放到域名切换后进行。

## 7. 切换 Cloudflare DNS

确认核云 IP 访问没问题后，再改 Cloudflare。

进入 Cloudflare 的 `gantim.pw` DNS 页面，把旧的 `app` 记录从爪云改成：

```text
Type: A
Name: app
Content: 186.244.244.193
Proxy status: DNS only
TTL: Auto
```

注意：

- 先用 `DNS only`，也就是灰云
- 不要先开代理橙云
- 如果旧记录是 CNAME，直接删除旧 CNAME 后新建 A 记录

本地检查解析是否切换成功：

```powershell
nslookup app.gantim.pw
```

看到 `186.244.244.193` 后继续下一步。

## 8. 切换到正式 HTTPS 域名

在本地 PowerShell 执行：

```powershell
ssh root@186.244.244.193 "cd /opt/grassroots-research-assistant && bash switch-to-domain.sh"
```

然后打开：

```text
https://app.gantim.pw
```

第一次签发 HTTPS 证书可能需要等待 1 到 5 分钟。

## 9. 正式验收

请按顺序检查：

1. 打开 `https://app.gantim.pw`
2. 使用原账号登录
3. 进入 `/projects`
4. 打开已有项目
5. 打开已有分享链接
6. 新建一次测试访谈
7. 检查上传图片是否能显示
8. 检查音频上传或语音功能是否正常
9. 检查 `/admin/settings/integrations` 里的集成配置是否还能使用

如果这些都正常，迁移完成。

## 10. 回滚方案

迁移完成后建议先保留爪云 2 到 3 天。

如果核云出问题：

1. 回到 Cloudflare DNS
2. 把 `app` 记录改回旧爪云 CNAME
3. 等 DNS 生效后恢复访问爪云

稳定后再停止或删除爪云应用，避免继续扣费。

## 11. 日常维护命令

查看状态：

```bash
cd /opt/grassroots-research-assistant
docker compose ps
```

查看日志：

```bash
cd /opt/grassroots-research-assistant
docker compose logs --tail=120 app
```

重启：

```bash
cd /opt/grassroots-research-assistant
docker compose restart
```

更新镜像：

```bash
cd /opt/grassroots-research-assistant
docker compose pull
docker compose up -d
```

手动备份：

```bash
cd /opt/grassroots-research-assistant
tar -czf "gra-backup-$(date +%Y%m%d-%H%M%S).tgz" data uploads
```
