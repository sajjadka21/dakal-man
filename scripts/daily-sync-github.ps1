# Daily laptop sync script for Dakal-e Man
# Fetches fresh OSM (+ optional OpenCelliD) towers and auto-pushes updates to GitHub.
# Cloudflare connected to your GitHub repo automatically deploys the updated site!

$ErrorActionPreference = "Stop"

$ProjectDir = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectDir

$LogDir = Join-Path $ProjectDir "logs"
if (-not (Test-Path $LogDir)) {
  New-Item -ItemType Directory -Path $LogDir | Out-Null
}
$LogFile = Join-Path $LogDir "daily-sync.log"
$Timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"

Add-Content -Path $LogFile -Value "[$Timestamp] Starting daily sync..."

try {
  # Export fresh static dataset into public/data/
  & node "scripts/export-static-data.mjs" 2>&1 | Tee-Object -FilePath $LogFile -Append
  if ($LASTEXITCODE -ne 0) {
    throw "export-static-data.mjs failed with exit code $LASTEXITCODE"
  }

  # Stage only data files
  $Changed = & git status --porcelain "public/data"
  if ([string]::IsNullOrWhiteSpace($Changed)) {
    Add-Content -Path $LogFile -Value "[$Timestamp] No data changes detected. Nothing to push."
    exit 0
  }

  $DateTag = Get-Date -Format "yyyy-MM-dd"
  & git add "public/data"
  & git commit -m "chore(data): daily tower sync $DateTag"
  & git push

  if ($LASTEXITCODE -ne 0) {
    throw "git push failed with exit code $LASTEXITCODE"
  }

  Add-Content -Path $LogFile -Value "[$Timestamp] Successfully pushed daily sync to GitHub."
} catch {
  Add-Content -Path $LogFile -Value "[$Timestamp] ERROR: $($_.Exception.Message)"
  exit 1
}
