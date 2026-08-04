<#
.SYNOPSIS
    Watches a folder for new "Prompt - *.md" files and forwards them to an
    n8n webhook for ingestion into the Prompt Builder SQLite database.

.PARAMETER WatchPath
    Folder to monitor. Default: C:\Temp\Prompts

.PARAMETER WebhookUrl
    Full URL of the n8n webhook endpoint.

.PARAMETER RescanMinutes
    How often to re-enumerate the watch folder for unprocessed "Prompt - *.md"
    files. A file that arrives while the webhook is down is renamed only on
    success, so it keeps its "Prompt - " name and is picked up by the next
    rescan. Set to 0 to disable. Default: 5

.EXAMPLE
    .\n8n-prompt-watcher.ps1 `
        -WatchPath  "C:\Temp\Prompts" `
        -WebhookUrl "http://your-n8n-server:5678/webhook/prompt-ingest"

.NOTES
    To register as a Windows Task Scheduler job that starts on login
    (run the following once in an elevated PowerShell session):

        $exe  = 'pwsh.exe'
        $args = '-NonInteractive -WindowStyle Hidden -File ' +
                '"C:\SupportLocal\GitHub\Prompt-Builder\scripts\n8n-prompt-watcher.ps1" ' +
                '-WatchPath "C:\Temp\Prompts" ' +
                '-WebhookUrl "http://your-n8n-server:5678/webhook/prompt-ingest"'
        $action  = New-ScheduledTaskAction -Execute $exe -Argument $args
        $trigger = New-ScheduledTaskTrigger -AtLogOn
        Register-ScheduledTask -TaskName 'PromptBuilderWatcher' `
            -Action $action -Trigger $trigger -RunLevel Highest
#>
param(
    [string]$WatchPath  = 'C:\Temp\Prompts',
    [string]$WebhookUrl = 'http://your-n8n-server:5678/webhook/prompt-ingest',
    [int]$RescanMinutes = 5
)

# ---------------------------------------------------------------------------
# Guards
# ---------------------------------------------------------------------------
if ($WebhookUrl -like '*your-n8n-server*') {
    Write-Warning 'WebhookUrl has not been configured. Pass -WebhookUrl or edit the default at the top of this script.'
}

if (-not (Test-Path $WatchPath)) {
    New-Item -ItemType Directory -Path $WatchPath -Force | Out-Null
    Write-Host "Created watch folder: $WatchPath"
}

# ---------------------------------------------------------------------------
# HTTP sender — runs in the main loop, not in the event handler runspace
# ---------------------------------------------------------------------------
function Send-PromptToWebhook {
    param(
        [string]$FilePath,
        [string]$FileName,
        [string]$Url
    )

    # Retry up to 3 times; the creating process may still be writing the file
    $maxAttempts = 3
    $content     = $null

    for ($attempt = 1; $attempt -le $maxAttempts; $attempt++) {
        try {
            $content = [System.IO.File]::ReadAllText($FilePath, [System.Text.Encoding]::UTF8)
            break
        }
        catch [System.IO.IOException] {
            if ($attempt -eq $maxAttempts) {
                Write-Warning "$(Get-Date -Format 's') [FAIL] Cannot read after $maxAttempts attempts: $FileName"
                return $false
            }
            Start-Sleep -Milliseconds (400 * $attempt)
        }
    }

    try {
        $body = [ordered]@{
            filename = $FileName
            content  = $content
        } | ConvertTo-Json -Depth 2 -Compress

        Invoke-RestMethod -Uri $Url -Method POST -Body $body `
            -ContentType 'application/json' -TimeoutSec 30 | Out-Null

        Write-Host "$(Get-Date -Format 's') [OK]    $FileName"
        return $true
    }
    catch {
        Write-Warning "$(Get-Date -Format 's') [ERROR] $FileName — $($_.Exception.Message)"
        return $false
    }
}

function Rename-ProcessedPromptFile {
    param(
        [string]$FilePath,
        [string]$FileName
    )

    if ($FileName -notmatch '^Prompt - (.+)$') {
        return
    }

    $baseName = $Matches[1]
    $targetName = "Uploaded - $baseName"
    $targetPath = Join-Path -Path (Split-Path -Parent $FilePath) -ChildPath $targetName

    # Avoid collisions if an uploaded file with the same name already exists.
    if (Test-Path $targetPath) {
        $stem = [System.IO.Path]::GetFileNameWithoutExtension($baseName)
        $ext = [System.IO.Path]::GetExtension($baseName)
        $suffix = Get-Date -Format 'yyyyMMdd-HHmmss'
        $targetName = "Uploaded - $stem-$suffix$ext"
        $targetPath = Join-Path -Path (Split-Path -Parent $FilePath) -ChildPath $targetName
    }

    try {
        Rename-Item -Path $FilePath -NewName $targetName -ErrorAction Stop
        Write-Host "$(Get-Date -Format 's') [RENAMED] $FileName -> $targetName"
    }
    catch {
        Write-Warning "$(Get-Date -Format 's') [WARN] Uploaded but failed to rename '$FileName' — $($_.Exception.Message)"
    }
}

# ---------------------------------------------------------------------------
# FileSystemWatcher — enqueues paths; the main loop dequeues and sends
# ---------------------------------------------------------------------------
$queue   = [System.Collections.Concurrent.ConcurrentQueue[string]]::new()
$watcher = [System.IO.FileSystemWatcher]::new($WatchPath, '*.md')
$watcher.NotifyFilter          = [System.IO.NotifyFilters]::FileName
$watcher.IncludeSubdirectories = $false
$watcher.EnableRaisingEvents   = $true

# The action scriptblock runs in a separate runspace; use MessageData to pass
# the queue reference in (no $using: or closures needed).
$handler = {
    $name = $Event.SourceEventArgs.Name
    $path = $Event.SourceEventArgs.FullPath
    if ($name -match '^Prompt - .+\.md$') {
        $Event.MessageData.Enqueue($path)
    }
}

$subscription = Register-ObjectEvent `
    -InputObject $watcher `
    -EventName   Created  `
    -Action      $handler `
    -MessageData $queue

$subscriptionRenamed = Register-ObjectEvent `
    -InputObject $watcher `
    -EventName   Renamed  `
    -Action      $handler `
    -MessageData $queue

# ---------------------------------------------------------------------------
# Sweep — enqueues every unprocessed file currently on disk
#
# A file is "unprocessed" precisely because it still has its "Prompt - " name;
# Rename-ProcessedPromptFile only renames after a successful upload. So one
# sweep is both the startup catch-up and the periodic retry: anything that
# failed (webhook down, n8n restarting) is simply still there next time.
# The server's upsert is idempotent, so a duplicate delivery is harmless.
# ---------------------------------------------------------------------------
function Add-PendingPromptFiles {
    param(
        [string]$Path,
        [System.Collections.Concurrent.ConcurrentQueue[string]]$Queue,
        # Skip files still being written; matches the debounce in the main loop
        [int]$MinimumAgeSeconds = 2
    )

    $cutoff = (Get-Date).AddSeconds(-$MinimumAgeSeconds)
    $queued = 0

    Get-ChildItem -Path $Path -Filter 'Prompt - *.md' -File -ErrorAction SilentlyContinue |
        Where-Object { $_.LastWriteTime -lt $cutoff } |
        ForEach-Object {
            # A path already sitting in the queue would be sent twice in a row;
            # harmless, but noisy in the log
            if (-not ($Queue.ToArray() -contains $_.FullName)) {
                $Queue.Enqueue($_.FullName)
                $queued++
            }
        }

    return $queued
}

# Process any matching files that already exist when the watcher starts.
Add-PendingPromptFiles -Path $WatchPath -Queue $queue -MinimumAgeSeconds 0 | Out-Null

Write-Host "Watching : $WatchPath"
Write-Host "Webhook  : $WebhookUrl"
Write-Host "Filter   : Prompt - *.md"
Write-Host "Startup  : Existing matching files are queued once on launch"
if ($RescanMinutes -gt 0) {
    Write-Host "Rescan   : Every $RescanMinutes minute(s), unprocessed files are re-queued"
} else {
    Write-Host "Rescan   : Disabled"
}
Write-Host "Press Ctrl+C to stop.`n"

$nextRescan = if ($RescanMinutes -gt 0) { (Get-Date).AddMinutes($RescanMinutes) } else { [datetime]::MaxValue }

try {
    while ($true) {
        $filePath = $null
        while ($queue.TryDequeue([ref]$filePath)) {
            $fileName = [System.IO.Path]::GetFileName($filePath)
            # The file may have been renamed by an earlier pass through the queue
            if (-not (Test-Path -LiteralPath $filePath)) { continue }
            # Brief pause to let the writing process finish flushing
            Start-Sleep -Milliseconds 500
            $uploaded = Send-PromptToWebhook -FilePath $filePath -FileName $fileName -Url $WebhookUrl
            if ($uploaded) {
                Rename-ProcessedPromptFile -FilePath $filePath -FileName $fileName
            }
        }

        if ((Get-Date) -ge $nextRescan) {
            $requeued = Add-PendingPromptFiles -Path $WatchPath -Queue $queue
            if ($requeued -gt 0) {
                Write-Host "$(Get-Date -Format 's') [RESCAN] Re-queued $requeued unprocessed file(s)"
            }
            $nextRescan = (Get-Date).AddMinutes($RescanMinutes)
        }

        Start-Sleep -Milliseconds 200
    }
}
finally {
    $subscription | Unregister-Event -ErrorAction SilentlyContinue
    $subscriptionRenamed | Unregister-Event -ErrorAction SilentlyContinue
    $watcher.EnableRaisingEvents = $false
    $watcher.Dispose()
    Write-Host "`nWatcher stopped."
}
