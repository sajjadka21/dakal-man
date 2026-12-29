# Registers a daily Windows Task Scheduler job to sync towers & push to GitHub.
# Run once in PowerShell:
#   .\scripts\register-daily-task.ps1
# Optional custom time (24h format):
#   .\scripts\register-daily-task.ps1 -RunAt "08:30"

param(
  [string]$TaskName = "DakalMan-DailySync",
  [string]$RunAt = "09:00"
)

$ScriptPath = Join-Path $PSScriptRoot "daily-sync-github.ps1"
$Action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$ScriptPath`""
$Trigger = New-ScheduledTaskTrigger -Daily -At $RunAt
$Settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -DontStopIfGoingOnBatteries -AllowStartIfOnBatteries

Register-ScheduledTask -TaskName $TaskName -Action $Action -Trigger $Trigger -Settings $Settings -Force | Out-Null

Write-Host "Task '$TaskName' registered successfully!" -ForegroundColor Green
Write-Host "Runs daily at $RunAt (and catches up if laptop was asleep)." -ForegroundColor Cyan
Write-Host "To run it right now: Start-ScheduledTask -TaskName '$TaskName'"
Write-Host "To remove it later: Unregister-ScheduledTask -TaskName '$TaskName' -Confirm:`$false"
