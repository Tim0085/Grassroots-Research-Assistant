param(
  [Parameter(Mandatory = $true)]
  [string]$Url,

  [int]$TimeoutSeconds = 45
)

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$launcherStateDir = Join-Path $repoRoot "scripts/.launcher"
$logFile = Join-Path $launcherStateDir "open-browser.log"

if (-not (Test-Path $launcherStateDir)) {
  New-Item -ItemType Directory -Path $launcherStateDir -Force | Out-Null
}

function Write-Log([string]$message) {
  $timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
  Add-Content -Path $logFile -Value "[$timestamp] $message"
}

function Test-UrlReady([string]$targetUrl) {
  try {
    $uri = [System.Uri]$targetUrl
    $port = if ($uri.Port -gt 0) { $uri.Port } elseif ($uri.Scheme -eq "https") { 443 } else { 80 }
    $client = New-Object System.Net.Sockets.TcpClient

    try {
      $result = $client.BeginConnect($uri.Host, $port, $null, $null)
      if (-not $result.AsyncWaitHandle.WaitOne(1000, $false)) {
        return $false
      }

      $client.EndConnect($result)
      return $true
    } finally {
      $client.Close()
    }
  } catch {
    return $false
  }
}

function Try-OpenDefaultBrowser([string]$targetUrl) {
  try {
    Start-Process $targetUrl | Out-Null
    Write-Log "Opened via Start-Process default handler: $targetUrl"
    return $true
  } catch {
    Write-Log "Default handler failed: $($_.Exception.Message)"
  }

  try {
    Start-Process "cmd.exe" -ArgumentList "/c", "start", "", $targetUrl -WindowStyle Hidden | Out-Null
    Write-Log "Opened via cmd start: $targetUrl"
    return $true
  } catch {
    Write-Log "cmd start failed: $($_.Exception.Message)"
  }

  try {
    Start-Process "explorer.exe" -ArgumentList $targetUrl | Out-Null
    Write-Log "Opened via explorer.exe: $targetUrl"
    return $true
  } catch {
    Write-Log "explorer.exe failed: $($_.Exception.Message)"
  }

  return $false
}

function Try-OpenKnownBrowser([string]$browserPath, [string]$targetUrl, [string]$label) {
  if (-not (Test-Path $browserPath)) {
    Write-Log "$label not found: $browserPath"
    return $false
  }

  try {
    Start-Process -FilePath $browserPath -ArgumentList $targetUrl | Out-Null
    Write-Log ("Opened via {0}: {1}" -f $label, $browserPath)
    return $true
  } catch {
    Write-Log ("{0} failed: {1}" -f $label, $_.Exception.Message)
    return $false
  }
}

Write-Log "Browser helper started for $Url"

$deadline = (Get-Date).AddSeconds($TimeoutSeconds)
while ((Get-Date) -lt $deadline) {
  if (Test-UrlReady -targetUrl $Url) {
    Write-Log "URL is ready: $Url"
    break
  }

  Start-Sleep -Milliseconds 800
}

Write-Log "Ready check finished. Starting browser launch attempts."

$opened = $false

if (-not $opened) {
  $opened = Try-OpenDefaultBrowser -targetUrl $Url
}

if (-not $opened) {
  $edgePaths = @(
    "$env:LocalAppData\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles(x86)\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
  )

  foreach ($edgePath in $edgePaths) {
    if (Try-OpenKnownBrowser -browserPath $edgePath -targetUrl $Url -label "Microsoft Edge") {
      $opened = $true
      break
    }
  }
}

if (-not $opened) {
  $chromePaths = @(
    "$env:LocalAppData\Google\Chrome\Application\chrome.exe",
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "$env:ProgramFiles(x86)\Google\Chrome\Application\chrome.exe"
  )

  foreach ($chromePath in $chromePaths) {
    if (Try-OpenKnownBrowser -browserPath $chromePath -targetUrl $Url -label "Google Chrome") {
      $opened = $true
      break
    }
  }
}

if (-not $opened) {
  Write-Log "All browser launch methods failed for $Url"
  exit 1
}

Write-Log "Browser launch completed successfully for $Url"
