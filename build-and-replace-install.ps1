[CmdletBinding()]
param(
    [switch]$NoRun,
    [switch]$Server,
    [ValidateRange(1024, 65535)][int]$ServerPort = 38147
)

# Same build as build-and-run.ps1 (it is called with -NoRun, so both stay in step), then the new executable replaces
# the one in the installed Game Access. The install folder comes from the uninstall entry the installer writes;
# without one it is the installer's default, C:\Program Files\gameAccess.
# Only the executable, the controller's watcher (gameaccess-mando.exe) and the AI apps' bridge (gameaccess-mcp.exe) change: runtime\ and biblioteca-imagenes\ stay as the installer left them, and Windows keeps
# showing the installed version. The previous executable is kept next to it as gameaccess-desktop.exe.bak.

$ErrorActionPreference = 'Stop'
$projectRoot = $PSScriptRoot
$buildScript = Join-Path $projectRoot 'build-and-run.ps1'
$sourceExe = Join-Path $projectRoot 'apps\desktop\src-tauri\target\release\gameaccess-desktop.exe'
$exeName = 'gameaccess-desktop.exe'
$watcherName = 'gameaccess-mando.exe'
$sourceWatcher = Join-Path (Split-Path -Parent $sourceExe) $watcherName
$bridgeName = 'gameaccess-mcp.exe'
$sourceBridge = Join-Path (Split-Path -Parent $sourceExe) $bridgeName

function Get-GameAccessInstallDir {
    $keys = @(
        'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\gameAccess',
        'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\gameAccess'
    )
    foreach ($key in $keys) {
        $entry = Get-ItemProperty -LiteralPath $key -ErrorAction SilentlyContinue
        if ($entry -and $entry.InstallLocation) { return $entry.InstallLocation.Trim('"') }
    }
    return Join-Path $env:ProgramFiles 'gameAccess'
}

function Test-IsAdmin {
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
    return ([Security.Principal.WindowsPrincipal]$identity).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

try {
    $installDir = Get-GameAccessInstallDir
    $installedExe = Join-Path $installDir $exeName
    if (-not (Test-Path -LiteralPath $installedExe -PathType Leaf)) {
        throw "Game Access is not installed in $installDir (no $exeName there). Install it once with the installer first."
    }
    Write-Host "Installed Game Access: $installedExe"

    # The build closes every running Game Access, the installed one included, so its executable can be replaced.
    $buildArgs = @{ NoRun = $true; ServerPort = $ServerPort }
    if ($Server) { $buildArgs.Server = $true }
    $global:LASTEXITCODE = 0
    & $buildScript @buildArgs
    if ($LASTEXITCODE -ne 0) { throw "Build failed (exit $LASTEXITCODE). The installed executable was not touched." }
    if (-not (Test-Path -LiteralPath $sourceExe -PathType Leaf)) { throw "Missing release: $sourceExe" }

    $expectedHash = (Get-FileHash -LiteralPath $sourceExe -Algorithm SHA256).Hash
    # The installed copy can start again while the build runs (its own relaunch, the tray, autostart); a running
    # executable cannot be replaced, so it is closed again right before the copy.
    foreach ($appProcess in Get-Process) {
        try { $processPath = $appProcess.Path } catch { continue }
        if ($processPath -ne $installedExe) { continue }
        Write-Host "Closing the installed Game Access (PID $($appProcess.Id))"
        $null = $appProcess.CloseMainWindow()
        if (-not $appProcess.WaitForExit(5000)) {
            $appProcess.Kill()
            if (-not $appProcess.WaitForExit(5000)) { throw 'The installed Game Access did not exit.' }
        }
    }
    # Keep the previous executable, then copy the new one over it. Program Files needs administrator rights:
    # without them only this step asks for them (one UAC prompt).
    # The elevated window is hidden, so a failure is written to a file and shown here.
    $errorFile = Join-Path $env:TEMP 'gameaccess-replace-error.txt'
    Remove-Item -LiteralPath $errorFile -ErrorAction SilentlyContinue
    $installedWatcher = Join-Path $installDir $watcherName
    $installedBridge = Join-Path $installDir $bridgeName
    $replace = "`$ErrorActionPreference='Stop'; try { Copy-Item -LiteralPath '$installedExe' -Destination '$installedExe.bak' -Force; Copy-Item -LiteralPath '$sourceExe' -Destination '$installedExe' -Force; Get-Process -Name 'gameaccess-mando' -ErrorAction SilentlyContinue | Stop-Process -Force; Start-Sleep -Milliseconds 500; Copy-Item -LiteralPath '$sourceWatcher' -Destination '$installedWatcher' -Force; Get-Process -Name 'gameaccess-mcp' -ErrorAction SilentlyContinue | Where-Object { `$_.Path -eq '$installedBridge' } | Stop-Process -Force; Start-Sleep -Milliseconds 500; Copy-Item -LiteralPath '$sourceBridge' -Destination '$installedBridge' -Force } catch { `$_ | Out-File -LiteralPath '$errorFile'; exit 1 }"
    if (Test-IsAdmin) {
        Invoke-Expression $replace
    } else {
        Write-Host 'Replacing the installed executable needs administrator rights; Windows will ask for them.'
        $encoded = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($replace))
        $elevated = Start-Process -FilePath 'powershell.exe' -Verb RunAs -Wait -PassThru -WindowStyle Hidden `
            -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', $encoded)
        if ($elevated.ExitCode -ne 0) {
            $reason = if (Test-Path -LiteralPath $errorFile) { (Get-Content -LiteralPath $errorFile -Raw).Trim() } else { 'the administrator prompt was declined' }
            throw "Could not replace $installedExe (exit $($elevated.ExitCode)): $reason"
        }
    }

    if ((Get-FileHash -LiteralPath $installedExe -Algorithm SHA256).Hash -ne $expectedHash) {
        throw "The executable in $installDir does not match the new build; the previous one is at $installedExe.bak."
    }
    Write-Host "Replaced: $installedExe | SHA256: $expectedHash"
    Write-Host "Previous executable kept at $installedExe.bak"

    if (-not $NoRun) {
        Start-Process -FilePath $installedExe -WorkingDirectory $installDir
    }
} catch {
    Write-Error $_ -ErrorAction Continue
    exit 1
}
