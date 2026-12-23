# Instala arranque automático del stack demo al iniciar sesión.
# Requiere Docker Desktop con "Start when you log in" habilitado.
# Uso:
#   powershell -File scripts/install-autostart.ps1
# Quitar:
#   powershell -File scripts/install-autostart.ps1 -Uninstall

param(
	[switch]$Uninstall,
	[string]$TaskName = "SikaDemoDockerUp",
	[string]$RunValueName = "SikaDemoDockerUp"
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$upScript = Join-Path $root "scripts\start-sika.ps1"
$wrapper = Join-Path $root "scripts\demo-autostart.cmd"
$startupDir = [Environment]::GetFolderPath("Startup")
$startupShortcut = Join-Path $startupDir "SikaDemoDockerUp.lnk"
$runKey = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Run"

function Unregister-TaskSafe {
	Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue
}

if ($Uninstall) {
	Unregister-TaskSafe
	Remove-ItemProperty -Path $runKey -Name $RunValueName -ErrorAction SilentlyContinue
	if (Test-Path $startupShortcut) { Remove-Item $startupShortcut -Force }
	if (Test-Path $wrapper) { Remove-Item $wrapper -Force }
	Write-Host "Autostart de Sika eliminado." -ForegroundColor Green
	exit 0
}

if (-not (Test-Path $upScript)) {
	throw "No se encontró $upScript"
}

# Espera 2 min a Docker Desktop y después levanta compose.
$cmd = @"
@echo off
setlocal
set ROOT=$root
cd /d "%ROOT%"
timeout /t 120 /nobreak >nul
powershell -NoProfile -ExecutionPolicy Bypass -File "%ROOT%\scripts\start-sika.ps1" -Headless >> "%ROOT%\backups\autostart.log" 2>&1
"@

if (-not (Test-Path (Join-Path $root "backups"))) {
	New-Item -ItemType Directory -Path (Join-Path $root "backups") | Out-Null
}
Set-Content -Path $wrapper -Value $cmd -Encoding ASCII

$registeredTask = $false
try {
	$action = New-ScheduledTaskAction -Execute $wrapper -WorkingDirectory $root
	$trigger = New-ScheduledTaskTrigger -AtLogOn
	$trigger.Delay = "PT2M"
	$principal = New-ScheduledTaskPrincipal `
		-UserId $env:USERNAME `
		-LogonType Interactive `
		-RunLevel Limited
	$settings = New-ScheduledTaskSettingsSet `
		-AllowStartIfOnBatteries `
		-DontStopIfGoingOnBatteries `
		-StartWhenAvailable `
		-MultipleInstances IgnoreNew `
		-ExecutionTimeLimit (New-TimeSpan -Hours 1)

	Register-ScheduledTask `
		-TaskName $TaskName `
		-Action $action `
		-Trigger $trigger `
		-Principal $principal `
		-Settings $settings `
		-Description "Levanta Gestión Docker (API + web + Postgres + backup); Cloudflared corre como servicio Windows" `
		-Force | Out-Null
	$registeredTask = $true
	Write-Host "Tarea '$TaskName' registrada al iniciar sesión." -ForegroundColor Green
} catch {
	Write-Host "Task Scheduler: acceso denegado. Uso inicio de usuario (HKCU Run)." -ForegroundColor Yellow
}

if (-not $registeredTask) {
	New-ItemProperty -Path $runKey -Name $RunValueName -Value "`"$wrapper`"" -PropertyType String -Force | Out-Null
	$wshell = New-Object -ComObject WScript.Shell
	$shortcut = $wshell.CreateShortcut($startupShortcut)
	$shortcut.TargetPath = $wrapper
	$shortcut.WorkingDirectory = $root
	$shortcut.WindowStyle = 7
	$shortcut.Description = "Levanta API/web Sika al iniciar sesión"
	$shortcut.Save()
	Write-Host "Autostart de usuario instalado (Run + Carpeta Inicio)." -ForegroundColor Green
}

Write-Host "Docker Desktop: Settings → General → Start Docker Desktop when you log in (ya seteado AutoStart=true)."
Write-Host "Log: backups\autostart.log"
Write-Host "Probar ahora: powershell -File scripts\start-sika.ps1"
Write-Host "Desinstalar: powershell -File scripts\install-autostart.ps1 -Uninstall"
