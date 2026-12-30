<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit(1);
require dirname(__DIR__) . '/src/bootstrap.php';
try {
    $db = new SSC\Database(esm_config());
    $directory = dirname(__DIR__) . '/backups';
    if (!is_dir($directory) && !mkdir($directory, 0700, true)) throw new RuntimeException('Privater Sicherungsordner konnte nicht angelegt werden.');
    SSC\Schema::backup($db, $directory . '/before-v' . SSC\Schema::VERSION . '-' . date('Ymd-His') . '-' . bin2hex(random_bytes(3)) . '.sql');
    SSC\Schema::upgrade($db);
    echo 'Datenbank aktualisiert. Sicherung im privaten Ordner backups/.', PHP_EOL;
} catch (Throwable $error) {
    fwrite(STDERR, 'Update fehlgeschlagen. Sicherung beibehalten und Konfiguration sowie Datenbankversion prüfen.' . PHP_EOL); exit(1);
}
