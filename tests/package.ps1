$ErrorActionPreference = 'Stop'
$workspacePath = Split-Path -Parent $PSScriptRoot
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$version = (Get-Content -LiteralPath (Join-Path $workspacePath 'VERSION') -Raw).Trim()
$archivePath = Join-Path $workspacePath ('release\EisstockManager-' + $version + '.zip')
$archive = [IO.Compression.ZipFile]::OpenRead($archivePath)
try {
    $names = @($archive.Entries | ForEach-Object FullName)
    foreach ($required in @('public/index.php','public/api/index.php','public/.htaccess','.htaccess','public/assets/club-logo.svg','src/TournamentService.php','src/GroupFormat.php','src/GroupService.php','database/migrations/006_groups.sql','src/BracketService.php','src/Schema.php','config/config.example.php','database/schema.sql','database/migrations/002_modes_visibility_bracket.sql','docs/IONOS.md','docs/PRUEFBERICHT.md','README.md')) {
        if ($names -notcontains $required) { throw ('Paketdatei fehlt: ' + $required) }
    }
    if ($names -notcontains 'database/migrations/003_configurable_ends.sql') { throw 'Migration auf Schema 3 fehlt.' }
    if ($names -notcontains 'database/migrations/004_starting_order.sql') { throw 'Migration auf Schema 4 fehlt.' }
    if ($names -notcontains 'database/migrations/005_match_colors.sql') { throw 'Migration auf Schema 5 fehlt.' }
    $secretText = [IO.File]::ReadAllText((Join-Path $workspacePath '.qa\test-config.php')) + [IO.File]::ReadAllText((Join-Path $workspacePath '.qa\http-fixture.json'))
    $localConfigPath = Join-Path $workspacePath '.qa\local-config.php'
    if (Test-Path -LiteralPath $localConfigPath) { $secretText += [IO.File]::ReadAllText($localConfigPath) }
    $testSecrets = @([regex]::Matches($secretText, '[a-f0-9]{40,}') | ForEach-Object Value | Select-Object -Unique)
    foreach ($entry in $archive.Entries) {
        if ($entry.FullName.Contains('\') -or $entry.FullName -match '(^|/)(\.qa|tests|entwurf|node_modules)(/|$)|(^|/)local\.php$|^public/app-path\.php$') { throw ('Unerwünschte Datei im Paket: ' + $entry.FullName) }
        $reader = New-Object IO.StreamReader($entry.Open())
        try {
            $contents = $reader.ReadToEnd()
            foreach ($testSecret in $testSecrets) { if ($contents.Contains($testSecret)) { throw ('Lokale Testkennung im Paket: ' + $entry.FullName) } }
        } finally { $reader.Dispose() }
    }
    Write-Output ('Upload-Paket geprüft: ' + $archive.Entries.Count + ' Dateien, beide .htaccess-Dateien, Linux-kompatible Pfade, keine lokalen Konfigurationen oder Testkennungen.')
} finally { $archive.Dispose() }
$checksum = (Get-FileHash -LiteralPath $archivePath -Algorithm SHA256).Hash.ToLowerInvariant()
[IO.File]::WriteAllText(($archivePath + '.sha256'), ($checksum + '  EisstockManager-' + $version + '.zip' + [Environment]::NewLine), (New-Object Text.UTF8Encoding($false)))
Get-Item -LiteralPath $archivePath | Select-Object Name,Length
