param([switch]$SinCifrar)
. "C:\AgenteClaude\1 AGENTE SQL\tools\_common.ps1"
$cadena = (Get-ConnectionString).TrimEnd(';')
if ($SinCifrar) { $cadena += ';Encrypt=False' }
[Environment]::SetEnvironmentVariable('ConnectionStrings__Erp', $cadena, 'User')
Write-Host 'Hecho: variable ConnectionStrings__Erp guardada para tu usuario. Reinicia la API para que la use.'
