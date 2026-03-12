param(
  [string]$Owner = "Tim0085",
  [string]$Repo = "Grassroots-Research-Assistant",
  [string]$Tag = "v1.0",
  [string]$Title = "Grassroots Research Assistant v1.0",
  [string]$NotesFile = "RELEASE_NOTES_v1.0.md",
  [string]$AssetPath = "D:\Code\PythonProject\v1.0-Grassroots-Research-Assistant-package.zip",
  [string]$Token = $env:GITHUB_TOKEN,
  [switch]$Draft,
  [switch]$Prerelease,
  [switch]$DryRun
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path

function Write-Step([string]$message) {
  Write-Host "[INFO] $message" -ForegroundColor Cyan
}

function Stop-WithError([string]$message) {
  Write-Host "[ERROR] $message" -ForegroundColor Red
  exit 1
}

function Resolve-InputPath([string]$pathValue) {
  if ([string]::IsNullOrWhiteSpace($pathValue)) {
    Stop-WithError "路径参数不能为空。"
  }

  if ([System.IO.Path]::IsPathRooted($pathValue)) {
    return $pathValue
  }

  return (Join-Path $repoRoot $pathValue)
}

function Get-StatusCodeFromError([System.Management.Automation.ErrorRecord]$errorRecord) {
  $response = $errorRecord.Exception.Response
  if (-not $response) {
    return -1
  }

  try {
    return [int]$response.StatusCode.value__
  } catch {
    try {
      return [int]$response.StatusCode
    } catch {
      return -1
    }
  }
}

function New-GitHubHeaders() {
  return @{
    Authorization = "Bearer $Token"
    Accept = "application/vnd.github+json"
    "X-GitHub-Api-Version" = "2022-11-28"
    "User-Agent" = "Grassroots-Research-Assistant-Release-Script"
  }
}

function Invoke-GitHubJson([string]$method, [string]$uri, $body = $null) {
  $headers = New-GitHubHeaders
  if ($null -ne $body) {
    $json = $body | ConvertTo-Json -Depth 10
    return Invoke-RestMethod -Method $method -Uri $uri -Headers $headers -ContentType "application/json; charset=utf-8" -Body $json
  }

  return Invoke-RestMethod -Method $method -Uri $uri -Headers $headers
}

function Invoke-GitHubAssetUpload([string]$uri, [string]$filePath) {
  $headers = New-GitHubHeaders
  return Invoke-RestMethod -Method Post -Uri $uri -Headers $headers -ContentType "application/zip" -InFile $filePath
}

$notesFullPath = Resolve-InputPath $NotesFile
$assetFullPath = Resolve-InputPath $AssetPath

if (-not (Test-Path $notesFullPath)) {
  Stop-WithError "未找到发布文案文件：$notesFullPath"
}

if (-not (Test-Path $assetFullPath)) {
  Stop-WithError "未找到 Release 附件：$assetFullPath"
}

$releaseBody = Get-Content -Path $notesFullPath -Raw -Encoding UTF8
$assetName = [System.IO.Path]::GetFileName($assetFullPath)
$releaseApiBase = "https://api.github.com/repos/$Owner/$Repo/releases"
$tagLookupUri = "$releaseApiBase/tags/$Tag"

if ($DryRun) {
  Write-Step "Dry run 模式，不会真正调用 GitHub API。"
  Write-Host "Repo      : $Owner/$Repo"
  Write-Host "Tag       : $Tag"
  Write-Host "Title     : $Title"
  Write-Host "NotesFile : $notesFullPath"
  Write-Host "AssetPath : $assetFullPath"
  exit 0
}

if ([string]::IsNullOrWhiteSpace($Token)) {
  Stop-WithError "未提供 GitHub Token。请通过 -Token 传入，或先设置环境变量 GITHUB_TOKEN。"
}

$release = $null
try {
  Write-Step "检查标签 $Tag 对应的 Release 是否已存在。"
  $release = Invoke-GitHubJson -method "GET" -uri $tagLookupUri
} catch {
  if ((Get-StatusCodeFromError $_) -ne 404) {
    throw
  }
}

if ($release) {
  Write-Step "发现已有 Release，正在更新文案。"
  $release = Invoke-GitHubJson -method "PATCH" -uri "$releaseApiBase/$($release.id)" -body @{
    name = $Title
    body = $releaseBody
    draft = [bool]$Draft
    prerelease = [bool]$Prerelease
  }
} else {
  Write-Step "未找到现有 Release，正在创建新 Release。"
  $release = Invoke-GitHubJson -method "POST" -uri $releaseApiBase -body @{
    tag_name = $Tag
    target_commitish = "main"
    name = $Title
    body = $releaseBody
    draft = [bool]$Draft
    prerelease = [bool]$Prerelease
    generate_release_notes = $false
  }
}

$existingAsset = $null
if ($release.assets) {
  $existingAsset = $release.assets | Where-Object { $_.name -eq $assetName } | Select-Object -First 1
}

if ($existingAsset) {
  Write-Step "发现同名附件，先删除旧附件：$assetName"
  Invoke-GitHubJson -method "DELETE" -uri "$releaseApiBase/assets/$($existingAsset.id)" | Out-Null
}

$uploadUrl = ($release.upload_url -replace "\{\?name,label\}$", "")
$uploadUri = "$uploadUrl?name=$([System.Uri]::EscapeDataString($assetName))"

Write-Step "正在上传附件：$assetName"
$uploadedAsset = Invoke-GitHubAssetUpload -uri $uploadUri -filePath $assetFullPath

Write-Host ""
Write-Host "Release 发布完成。" -ForegroundColor Green
Write-Host "Release 页面：$($release.html_url)"
Write-Host "附件名称：$($uploadedAsset.name)"
