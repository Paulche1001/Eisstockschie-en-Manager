param(
    [Parameter(Mandatory=$true)][ValidateSet('create','reset')][string]$Action,
    [Parameter(Mandatory=$true)][ValidatePattern('^[a-zA-Z0-9._-]{3,80}$')][string]$Username,
    [string]$PhpPath = 'php'
)
$ErrorActionPreference = 'Stop'
$password = Read-Host 'Neues Passwort (mindestens 12 Zeichen)' -AsSecureString
$repeat = Read-Host 'Passwort wiederholen' -AsSecureString
$plain = (New-Object Net.NetworkCredential('', $password)).Password
$confirmation = (New-Object Net.NetworkCredential('', $repeat)).Password
try {
    if ($plain -cne $confirmation) { throw 'Die Passwörter stimmen nicht überein.' }
    $script = Join-Path $PSScriptRoot 'user.php'
    $processInfo = New-Object Diagnostics.ProcessStartInfo
    $processInfo.FileName = $PhpPath
    $processInfo.Arguments = '"' + $script + '" ' + $Action + ' ' + $Username
    $processInfo.UseShellExecute = $false
    $processInfo.CreateNoWindow = $true
    $processInfo.RedirectStandardInput = $true
    $processInfo.RedirectStandardOutput = $true
    $processInfo.RedirectStandardError = $true
    $process = New-Object Diagnostics.Process
    $process.StartInfo = $processInfo
    [void]$process.Start()
    $inputBytes = [Text.Encoding]::UTF8.GetBytes($plain + "`n")
    $process.StandardInput.BaseStream.Write($inputBytes, 0, $inputBytes.Length)
    $process.StandardInput.BaseStream.Close()
    $result = $process.StandardOutput.ReadToEnd()
    $failure = $process.StandardError.ReadToEnd()
    $process.WaitForExit()
    if ($process.ExitCode -ne 0) { throw $failure }
    Write-Output $result.Trim()
} finally {
    $plain = $null; $confirmation = $null
    if ($inputBytes) { [Array]::Clear($inputBytes, 0, $inputBytes.Length) }
    $password.Dispose(); $repeat.Dispose()
}
