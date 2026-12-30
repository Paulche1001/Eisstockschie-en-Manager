$ErrorActionPreference = 'Stop'
$workspacePath = [IO.Path]::GetFullPath((Split-Path -Parent $PSScriptRoot))
$version = (Get-Content -LiteralPath (Join-Path $workspacePath 'VERSION') -Raw).Trim()
if ($version -notmatch '^\d+\.\d+\.\d+$') { throw 'Ungültige Versionsnummer.' }
$releasePath = Join-Path $workspacePath 'release'
$stagePath = Join-Path $workspacePath ('.qa\package-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $releasePath,$stagePath -Force | Out-Null
foreach ($directory in @('src','public','bin','database','docs')) {
    Copy-Item -LiteralPath (Join-Path $workspacePath $directory) -Destination (Join-Path $stagePath $directory) -Recurse
}
New-Item -ItemType Directory -Path (Join-Path $stagePath 'config') -Force | Out-Null
Copy-Item -LiteralPath (Join-Path $workspacePath 'config\config.example.php') -Destination (Join-Path $stagePath 'config\config.example.php')
foreach ($file in @('README.md','VERSION','.htaccess')) { Copy-Item -LiteralPath (Join-Path $workspacePath $file) -Destination (Join-Path $stagePath $file) }
foreach ($relative in @('public\app-path.php','public\assets\club-logo.png')) {
    $candidate = [IO.Path]::GetFullPath((Join-Path $stagePath $relative))
    if (-not $candidate.StartsWith($stagePath + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) { throw 'Unsicherer Paketpfad.' }
    if (Test-Path -LiteralPath $candidate) { Remove-Item -LiteralPath $candidate -Force }
}
$archive = Join-Path $releasePath ('EisstockManager-' + $version + '.zip')
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
if (Test-Path -LiteralPath $archive) { Remove-Item -LiteralPath $archive -Force }
$zip = [IO.Compression.ZipFile]::Open($archive, [IO.Compression.ZipArchiveMode]::Create)
try {
    foreach ($sourceFile in (Get-ChildItem -LiteralPath $stagePath -Recurse -File -Force)) {
        $entryName = $sourceFile.FullName.Substring($stagePath.Length + 1).Replace('\', '/')
        [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $sourceFile.FullName, $entryName, [IO.Compression.CompressionLevel]::Optimal) | Out-Null
    }
} finally { $zip.Dispose() }
$resolvedStage = [IO.Path]::GetFullPath($stagePath)
$qaRoot = [IO.Path]::GetFullPath((Join-Path $workspacePath '.qa'))
if (-not $resolvedStage.StartsWith($qaRoot + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) { throw 'Temporärer Paketordner liegt außerhalb des Arbeitsbereichs.' }
Remove-Item -LiteralPath $resolvedStage -Recurse -Force
Write-Output $archive
