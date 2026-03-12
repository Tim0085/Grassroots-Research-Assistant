
param(
  [switch]$NoBrowser,
  [switch]$SkipStart,
  [int]$PreferredPort = 3000
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$launcherStateDir = Join-Path $repoRoot "scripts/.launcher"
$launcherStateFile = Join-Path $launcherStateDir "dev-server.json"
$browserLogFile = Join-Path $launcherStateDir "open-browser.log"
Set-Location $repoRoot

try {
  $host.UI.RawUI.WindowTitle = "Grassroots Research Assistant 启动器"
} catch {}

function Write-Title([string]$message) {
  Write-Host ""
  Write-Host "=== $message ===" -ForegroundColor Cyan
}

function Write-Ok([string]$message) {
  Write-Host "[OK] $message" -ForegroundColor Green
}

function Write-WarnLine([string]$message) {
  Write-Host "[WARN] $message" -ForegroundColor Yellow
}

function Stop-WithError([string]$message) {
  Write-Host "[ERROR] $message" -ForegroundColor Red
  exit 1
}

function Ensure-Command([string]$name, [string]$installHint) {
  $command = Get-Command $name -ErrorAction SilentlyContinue
  if (-not $command) {
    Stop-WithError "未检测到 $name。$installHint"
  }
}

function Get-MajorVersion([string]$versionText) {
  $clean = $versionText.Trim()
  if ($clean.StartsWith("v")) {
    $clean = $clean.Substring(1)
  }

  return [int]($clean.Split(".")[0])
}

function Invoke-Checked([string]$label, [scriptblock]$action) {
  Write-Title $label
  & $action
  if ($LASTEXITCODE -ne 0) {
    Stop-WithError "$label 失败，请查看上方日志。"
  }
}

function Save-LauncherState([int]$port, [string]$url) {
  if (-not (Test-Path $launcherStateDir)) {
    New-Item -ItemType Directory -Path $launcherStateDir -Force | Out-Null
  }

  @{
    port = $port
    url = $url
    repoRoot = $repoRoot
    updatedAt = (Get-Date).ToString("o")
  } | ConvertTo-Json | Set-Content -Path $launcherStateFile -Encoding utf8
}

function Clear-LauncherState() {
  if (Test-Path $launcherStateFile) {
    Remove-Item $launcherStateFile -Force -ErrorAction SilentlyContinue
  }
}

function Start-BrowserWhenReady([string]$url) {
  $browserScript = Join-Path $PSScriptRoot "open-browser.ps1"
  if (-not (Test-Path $browserScript)) {
    throw "未找到浏览器辅助脚本：$browserScript"
  }

  Start-Process powershell.exe -WindowStyle Hidden -ArgumentList "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", $browserScript, "-Url", $url | Out-Null
}

function Get-EnvValue([string]$key) {
  if (-not (Test-Path ".env")) {
    return $null
  }

  $content = Get-Content -Path ".env" -Raw
  $match = [regex]::Match($content, "(?m)^$([regex]::Escape($key))=(.*)$")
  if (-not $match.Success) {
    return $null
  }

  $value = $match.Groups[1].Value.Trim()
  if ($value.StartsWith('"') -and $value.EndsWith('"')) {
    $value = $value.Substring(1, $value.Length - 2)
  }

  return $value
}

function Get-DatabaseFilePath() {
  $databaseUrl = Get-EnvValue "DATABASE_URL"
  if (-not $databaseUrl) {
    return $null
  }

  if (-not $databaseUrl.StartsWith("file:")) {
    return $null
  }

  $relativePath = $databaseUrl.Substring(5)
  if ($relativePath.StartsWith("./")) {
    $relativePath = $relativePath.Substring(2)
  }

  if ([System.IO.Path]::IsPathRooted($relativePath)) {
    return $relativePath
  }

  return (Join-Path (Join-Path $repoRoot "prisma") $relativePath)
}

function Get-AvailablePort([int]$preferredPort) {
  for ($port = $preferredPort; $port -lt ($preferredPort + 20); $port++) {
    $listener = $null
    try {
      $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $port)
      $listener.Start()
      return $port
    } catch {
      continue
    } finally {
      if ($listener) {
        $listener.Stop()
      }
    }
  }

  Stop-WithError "无法在端口 $preferredPort 到 $($preferredPort + 19) 之间找到可用端口。"
}

Write-Title "环境自检"
Ensure-Command "node" "请先安装 Node.js 20 或以上版本：https://nodejs.org/"
Ensure-Command "npm" "请确认 npm 已随 Node.js 一起安装。"

$nodeVersion = (& node -v).Trim()
$npmVersion = (& npm -v).Trim()

if ((Get-MajorVersion $nodeVersion) -lt 20) {
  Stop-WithError "检测到 Node.js $nodeVersion，本项目需要 Node.js 20 或更高版本。"
}

Write-Ok "Node.js 版本：$nodeVersion"
Write-Ok "npm 版本：$npmVersion"
Write-Title "配置文件检查"
if (-not (Test-Path ".env")) {
  if (Test-Path ".env.example") {
    Copy-Item ".env.example" ".env"
    Write-WarnLine "未找到 .env，已根据 .env.example 自动创建。请按需补充密钥配置。"
  } else {
    Stop-WithError "未找到 .env 和 .env.example，无法继续启动。"
  }
} else {
  Write-Ok "已检测到 .env"
}

$authSecret = Get-EnvValue "AUTH_SECRET"
if (-not $authSecret) {
  Write-WarnLine "AUTH_SECRET 为空，建议尽快设置为随机长字符串。"
} elseif ($authSecret -eq "replace-with-a-long-random-string") {
  Write-WarnLine "AUTH_SECRET 仍是示例值，建议替换为正式随机字符串。"
} else {
  Write-Ok "AUTH_SECRET 已配置"
}

if (-not (Get-EnvValue "DOUBAO_API_KEY")) {
  Write-WarnLine "未配置 DOUBAO_API_KEY，AI 追问和分析能力可能不可用。"
}

$tencentSecretId = Get-EnvValue "TENCENT_SPEECH_SECRET_ID"
$tencentSecretKey = Get-EnvValue "TENCENT_SPEECH_SECRET_KEY"
if (-not $tencentSecretId -or -not $tencentSecretKey) {
  Write-WarnLine "未完整配置腾讯云语音，实时转写和语音播报将不可用。"
}

$dependenciesReady = (Test-Path "node_modules") -and (Test-Path "node_modules\next") -and (Test-Path "node_modules\@prisma")
if (-not $dependenciesReady) {
  Invoke-Checked "安装依赖 npm install" { & npm install }
} else {
  Write-Title "依赖检查"
  Write-Ok "node_modules 已就绪"
}

$prismaClientReady = Test-Path "node_modules\.prisma\client\index.js"
if (-not $prismaClientReady) {
  Invoke-Checked "生成 Prisma Client" { & npm run db:generate }
} else {
  Write-Title "Prisma 检查"
  Write-Ok "Prisma Client 已就绪"
}

$databaseFile = Get-DatabaseFilePath
if ($databaseFile) {
  if (-not (Test-Path $databaseFile)) {
    Write-WarnLine "未检测到数据库文件：$databaseFile"
    Invoke-Checked "初始化数据库" { & npm run db:push }
  } else {
    Write-Title "数据库检查"
    Write-Ok "已检测到数据库文件：$databaseFile"
  }
} else {
  Write-Title "数据库检查"
  Write-WarnLine "DATABASE_URL 不是本地 SQLite 文件，已跳过本地数据库文件检查。"
}
$port = Get-AvailablePort $PreferredPort
Write-Title "端口检查"
if ($port -eq $PreferredPort) {
  Write-Ok "端口 $port 可用"
} else {
  Write-WarnLine "端口 $PreferredPort 已被占用，将改用端口 $port 启动。"
}

if ($SkipStart) {
  Write-Title "自检完成"
  Write-Ok "环境自检已完成，按要求未启动开发服务器。"
  exit 0
}

$url = "http://localhost:$port"
Write-Title "启动开发服务器"
Write-Host "项目地址：$url" -ForegroundColor Cyan
Write-Host "按 Ctrl + C 可停止服务。" -ForegroundColor DarkGray
Save-LauncherState -port $port -url $url

if (-not $NoBrowser) {
  try {
    Start-BrowserWhenReady -url $url
    Write-Ok "服务就绪后会自动打开浏览器。"
    Write-Host "浏览器日志：$browserLogFile" -ForegroundColor DarkGray
  } catch {
    Write-WarnLine "自动打开浏览器失败，请手动访问：$url"
  }
}

try {
  & npm run dev -- --hostname 0.0.0.0 --port $port
  exit $LASTEXITCODE
} finally {
  Clear-LauncherState
}
