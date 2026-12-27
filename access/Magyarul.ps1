# Windows OpenSSH. Keep the dedicated key on this computer.
[CmdletBinding()]
param(
    [Parameter(Mandatory=$true)][ValidatePattern('^[a-zA-Z0-9][a-zA-Z0-9.-]*$')][string]$PrivateHost,
    [Parameter(Mandatory=$true)][ValidatePattern('^SHA256:[a-zA-Z0-9+/]{43}$')][string]$Fingerprint,
    [switch]$Prepare
)
$ErrorActionPreference = 'Stop'
$Dir = Join-Path $HOME '.ssh'
$Key = Join-Path $Dir 'magyarul_ed25519'
$Hosts = Join-Path $Dir 'magyarul_hosts'
$SSH = (Get-Command ssh.exe).Source
if ($Prepare) {
    New-Item -Path $Dir -ItemType Directory -Force | Out-Null
    if ((Test-Path $Key) -or (Test-Path "$Key.pub")) { throw 'A dedicated key already exists.' }
    Write-Host 'Choose a passphrase. Send the owner only the .pub file.'
    & ssh-keygen.exe -t ed25519 -C 'Magyarul learner' -f $Key
    if ($LASTEXITCODE -ne 0) { throw 'Key creation failed.' }
    Write-Host "$Key.pub"
    return
}
if (!(Test-Path $Key)) { throw 'Run with -Prepare first.' }
if (Get-NetTCPConnection -State Listen -LocalPort 8421 -ErrorAction SilentlyContinue) { throw 'Local port 8421 is already in use.' }
$Candidates = @(& ssh-keyscan.exe -T 6 -t ed25519 $PrivateHost 2>$null | Where-Object { $_ -match ' ssh-ed25519 ' })
if (!$Candidates) { throw 'Cannot reach the private host.' }
$Temp = [System.IO.Path]::GetTempFileName()
try {
    $Candidates[0] | Set-Content -Encoding ascii $Temp
    $Actual = ((& ssh-keygen.exe -E sha256 -lf $Temp) -split '\s+')[1]
    if ($LASTEXITCODE -ne 0 -or $Actual -cne $Fingerprint) { throw 'Host fingerprint mismatch.' }
    Copy-Item -LiteralPath $Temp -Destination $Hosts -Force
} finally { Remove-Item -LiteralPath $Temp }
$Flags = @('-F','NUL','-NT','-i',('"' + $Key + '"'),'-o','IdentitiesOnly=yes','-o','ExitOnForwardFailure=yes',
    '-o','ServerAliveInterval=30','-o','ServerAliveCountMax=3','-o','StrictHostKeyChecking=yes',
    '-o',('"UserKnownHostsFile=' + $Hosts + '"'),'-o','GlobalKnownHostsFile=NUL','-o','HostKeyAlgorithms=ssh-ed25519',
    '-L','127.0.0.1:8421:127.0.0.1:8421',('magyarul-tunnel@' + $PrivateHost))
$Tunnel = Start-Process -FilePath $SSH -ArgumentList $Flags -NoNewWindow -PassThru
try {
    $Connected = $false
    for ($i=0; $i -lt 120; $i++) {
        if ($Tunnel.HasExited) { throw 'Tunnel closed. Check the private route and key.' }
        Start-Sleep -Milliseconds 500
        try {
            $Listener = Get-NetTCPConnection -State Listen -LocalPort 8421 -LocalAddress 127.0.0.1 -ErrorAction Stop
            if ($Listener.OwningProcess -ne $Tunnel.Id) { continue }
            $Health = Invoke-RestMethod -Uri 'http://127.0.0.1:8421/health' -TimeoutSec 2
            if ($Health.status -eq 'ok' -and $Health.lessons -eq 'ready') { $Connected = $true; break }
        } catch { continue }
    }
    if (!$Connected) { throw 'Magyarul is not ready. Check the home PC.' }
    Start-Process 'http://127.0.0.1:8421/'
    Read-Host 'Press Enter to close this private tunnel. Run the launcher again to reconnect'
} finally {
    if (!$Tunnel.HasExited) { Stop-Process -Id $Tunnel.Id }
}
