param(
  [int]$Port = 0,
  [switch]$Preview
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$launcherStateDir = Join-Path $repoRoot "scripts/.launcher"
$launcherStateFile = Join-Path $launcherStateDir "dev-server.json"
Set-Location $repoRoot

try {
  $host.UI.RawUI.WindowTitle = "Grassroots Research Assistant Stop Launcher"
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

function Get-LauncherState() {
  if (-not (Test-Path $launcherStateFile)) {
    return $null
  }

  try {
    return Get-Content -Path $launcherStateFile -Raw | ConvertFrom-Json
  } catch {
    Write-WarnLine "Launcher state file is invalid. Ignoring it."
    return $null
  }
}

function Clear-LauncherState() {
  if (Test-Path $launcherStateFile) {
    Remove-Item $launcherStateFile -Force -ErrorAction SilentlyContinue
  }
}

function Get-ListeningPid([int]$localPort) {
  try {
    $connection = Get-NetTCPConnection -State Listen -LocalPort $localPort -ErrorAction Stop | Select-Object -First 1
    if ($connection) {
      return [int]$connection.OwningProcess
    }
  } catch {}

  return $null
}

function Get-CandidatePorts() {
  $ports = @()
  for ($candidate = 3000; $candidate -lt 3020; $candidate++) {
    $listeningPid = Get-ListeningPid -localPort $candidate
    if (-not $listeningPid) {
      continue
    }

    try {
      $process = Get-Process -Id $listeningPid -ErrorAction Stop
    } catch {
      continue
    }

    if ($process.ProcessName -in @("node", "npm", "cmd")) {
      $ports += [PSCustomObject]@{
        Port = $candidate
        Pid = $listeningPid
        ProcessName = $process.ProcessName
      }
    }
  }

  return $ports
}

Write-Title "Stop development server"

$state = Get-LauncherState
$targetPort = $Port

if ($targetPort -le 0 -and $state -and $state.port) {
  $targetPort = [int]$state.port
  Write-Ok "Using launcher state port: $targetPort"
}

if ($targetPort -le 0) {
  $candidates = Get-CandidatePorts
  if ($candidates.Count -eq 1) {
    $targetPort = [int]$candidates[0].Port
    Write-WarnLine "No launcher state found. Will try port $targetPort."
  } elseif ($candidates.Count -gt 1) {
    Write-WarnLine "Multiple Node development services were found. Please specify a port."
    foreach ($candidate in $candidates) {
      Write-Host "- Port $($candidate.Port) | PID $($candidate.Pid) | Process $($candidate.ProcessName)"
    }
    Write-Host "Example: powershell -ExecutionPolicy Bypass -File .\scripts\stop-dev.ps1 -Port 3000"
    exit 1
  } else {
    Write-WarnLine "No development server was found."
    Clear-LauncherState
    exit 0
  }
}

$targetPid = Get-ListeningPid -localPort $targetPort
if (-not $targetPid) {
  Write-WarnLine "Nothing is listening on port $targetPort."
  if ($state -and [int]$state.port -eq $targetPort) {
    Clear-LauncherState
    Write-Ok "Removed stale launcher state."
  }
  exit 0
}

try {
  $process = Get-Process -Id $targetPid -ErrorAction Stop
} catch {
  Write-WarnLine "The process for port $targetPort is already gone."
  Clear-LauncherState
  exit 0
}

if ($Preview) {
  Write-Ok "Preview mode: would stop port $targetPort, PID $targetPid ($($process.ProcessName))."
  exit 0
}

Write-Host "Stopping port $targetPort | PID $targetPid | Process $($process.ProcessName)" -ForegroundColor Cyan

try {
  Stop-Process -Id $targetPid -Force -ErrorAction Stop
} catch {
  Stop-WithError "Failed to stop the process: $($_.Exception.Message)"
}

Start-Sleep -Milliseconds 400

if (Get-ListeningPid -localPort $targetPort) {
  Stop-WithError "The development server is still running. Please try again."
}

Clear-LauncherState
Write-Ok "Development server stopped."
