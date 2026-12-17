$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
if (-not $env:OPENAI_API_KEY) { throw 'OPENAI_API_KEY is missing' }
adb reverse tcp:8791 tcp:8791
if ($LASTEXITCODE -ne 0) { throw 'Check Android USB debugging' }
$ready = $null
try { $ready = Invoke-RestMethod http://127.0.0.1:8791/health -TimeoutSec 2 } catch {}
if (-not $ready.ready) {
    $node = Start-Process node -ArgumentList 'server.mjs' -WindowStyle Hidden -PassThru
    Start-Sleep -Seconds 1
    if ($node.HasExited) { throw 'Server failed to start' }
    $ready = Invoke-RestMethod http://127.0.0.1:8791/health
    Write-Host "Server PID $($node.Id)"
}
if (-not $ready.ready) { throw 'Check server key' }
if (-not (Test-Path -LiteralPath '.env.seats')) { throw 'Local seat table missing' }
adb reverse tcp:8081 tcp:8081
if ($LASTEXITCODE -ne 0) { throw 'USB Metro connection failed' }
function Test-NyangMetro {
    try {
        $manifest = Invoke-RestMethod -Uri 'http://127.0.0.1:8081/' -Headers @{'expo-platform'='android'; Accept='application/expo+json'} -TimeoutSec 5
        if ($manifest -is [byte[]]) { $manifest = [Text.Encoding]::UTF8.GetString($manifest) | ConvertFrom-Json }
        if ($manifest -is [string]) { $manifest = $manifest | ConvertFrom-Json }
        return ($manifest.extra.expoClient.slug -eq 'nyang-speed')
    } catch { return $false }
}
if (-not (Test-NyangMetro)) {
    if (Get-NetTCPConnection -LocalPort 8081 -State Listen -ErrorAction SilentlyContinue) { throw 'Check Metro on port 8081' }
    $env:EXPO_OFFLINE='1'
    $env:CI='1'
    $metro=Start-Process node -ArgumentList 'node_modules/expo/bin/cli','start','--go','--localhost','--port','8081' -WindowStyle Hidden -PassThru
    Write-Host "Metro PID $($metro.Id)"
    for ($i=0;$i -lt 40;$i++) {
        Start-Sleep -Seconds 1
        if ($metro.HasExited) { throw 'Metro failed to start' }
        if (Test-NyangMetro) { break }
    }
    if ($i -eq 40) { throw 'Metro startup timeout' }
}
adb shell am start -a android.intent.action.VIEW -d exp://127.0.0.1:8081 host.exp.exponent
