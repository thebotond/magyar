# Offline syntax and argument checks. Never call ssh.exe or inspect personal keys.
$ErrorActionPreference = 'Stop'
$Problems = $null
$Ast = [System.Management.Automation.Language.Parser]::ParseFile(
  (Join-Path $PSScriptRoot 'Magyarul.ps1'), [ref]$null, [ref]$Problems)
if ($Problems) { throw "$Problems" }
$Params = $Ast.ParamBlock.Parameters | ForEach-Object { $_.Name.VariablePath.UserPath }
foreach ($Required in ('PrivateHost','Fingerprint','Prepare')) {
    if ($Params -notcontains $Required) { throw "Missing $Required" }
}
Write-Host 'PowerShell syntax and launcher parameters OK'
