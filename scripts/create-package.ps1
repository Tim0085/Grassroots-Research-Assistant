param(
  [string]$OutputPath = "D:\Code\PythonProject\v1.0-Grassroots-Research-Assistant-package.zip"
)

$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$tempRoot = Join-Path ([System.IO.Path]::GetTempPath()) "grassroots-package-temp"

if (Test-Path $tempRoot) {
  cmd /c rmdir /s /q "$tempRoot" | Out-Null
}

if (Test-Path $OutputPath) {
  cmd /c del /f /q "$OutputPath" | Out-Null
}

New-Item -ItemType Directory -Path $tempRoot -Force | Out-Null

$robocopyCommand = @(
  "robocopy",
  ('"{0}"' -f $repoRoot),
  ('"{0}"' -f $tempRoot),
  "/E",
  "/XD", ".git", "node_modules", ".next", "out", "build", ".vercel", "coverage", "public\uploads", "scripts\.launcher",
  "/XF", ".env", ".env.local", ".env.development", ".env.production", "tmp_utf8_test.txt", "dev.db"
)

cmd /c ($robocopyCommand -join " ") | Out-Null

Compress-Archive -Path (Join-Path $tempRoot "*") -DestinationPath $OutputPath -Force
cmd /c rmdir /s /q "$tempRoot" | Out-Null

Write-Host "Package created: $OutputPath"
