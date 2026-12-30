<?php
declare(strict_types=1);
// Nur für die vorhandene portable Entwicklungsumgebung im Projektordner.
if (PHP_SAPI !== 'cli') exit(1);
require dirname(__DIR__) . '/src/bootstrap.php';

try {
    $root = dirname(__DIR__);
    $file = $root . '/.qa/local-config.php';
    $admin = new PDO('mysql:host=127.0.0.1;port=33079;charset=utf8mb4', 'root', '', [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    $normalize = static fn(string $path): string => strtolower(rtrim(str_replace('\\', '/', $path), '/'));
    $actual = $normalize((string) $admin->query('SELECT @@datadir')->fetchColumn());
    $expected = $normalize((string) realpath($root . '/.qa/database'));
    if ($actual !== $expected) throw new RuntimeException('Port 33079 gehört nicht zur lokalen Projektdatenbank. Bitte den anderen Datenbankserver unverändert lassen und den Port prüfen.');
    if (($argv[1] ?? '') === '--stop') {
        $admin->exec('SHUTDOWN');
        echo json_encode(['stopped' => true], JSON_THROW_ON_ERROR);
        exit;
    }

    if (is_file($file)) {
        $config = require $file;
        if (($config['database']['host'] ?? '') !== '127.0.0.1' || ($config['database']['port'] ?? 0) !== 33079 ||
            !str_starts_with($config['database']['name'] ?? '', 'esm_local_')) throw new RuntimeException('Die lokale Konfiguration verweist nicht auf eine eigene Entwicklungsdatenbank.');
    } else {
        $name = 'esm_local_' . bin2hex(random_bytes(5));
        $user = 'esm_dev_' . bin2hex(random_bytes(4));
        $password = bin2hex(random_bytes(24));
        $admin->exec("CREATE DATABASE `{$name}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
        $admin->exec('CREATE USER ' . $admin->quote($user) . "@'127.0.0.1' IDENTIFIED BY " . $admin->quote($password));
        $admin->exec('GRANT ALL ON `' . $name . '`.* TO ' . $admin->quote($user) . "@'127.0.0.1'");
        $admin->exec('USE `' . $name . '`');
        $schema = preg_replace('/^--.*$/m', '', file_get_contents($root . '/database/schema.sql'));
        foreach (explode(';', $schema) as $sql) if (trim($sql) !== '') $admin->exec($sql);
        $config = [
            'database' => ['host' => '127.0.0.1', 'port' => 33079, 'name' => $name, 'user' => $user, 'password' => $password],
            'app' => ['require_https' => false, 'timezone' => 'Europe/Berlin', 'secret' => bin2hex(random_bytes(32)), 'setup_token' => bin2hex(random_bytes(32)), 'session_idle_seconds' => 7200, 'session_max_seconds' => 43200],
        ];
        if (file_put_contents($file, "<?php\nreturn " . var_export($config, true) . ";\n", LOCK_EX) === false) throw new RuntimeException('Die lokale Konfiguration konnte nicht geschrieben werden.');
    }
    $db = new SSC\Database($config);
    $meta = $db->one('SELECT schema_version FROM esm_meta WHERE id = 1');
    if ($meta && (int) $meta['schema_version'] >= 1 && (int) $meta['schema_version'] < SSC\Schema::VERSION) {
        $directory = $root . '/.qa/backups';
        if (!is_dir($directory)) mkdir($directory, 0700, true);
        SSC\Schema::backup($db, $directory . '/before-v' . SSC\Schema::VERSION . '-' . date('Ymd-His') . '-' . bin2hex(random_bytes(3)) . '.sql');
        SSC\Schema::upgrade($db);
    } elseif (!$meta || (int) $meta['schema_version'] !== SSC\Schema::VERSION) throw new RuntimeException('Die lokale Datenbankversion passt nicht zur Anwendung.');
    if (strlen($config['app']['registration_key'] ?? '') < 64) {
        $config['app']['registration_key'] = bin2hex(random_bytes(32));
        if (file_put_contents($file, "<?php\nreturn " . var_export($config, true) . ";\n", LOCK_EX) === false) throw new RuntimeException('Der lokale Vereinsschlüssel konnte nicht gespeichert werden.');
    }
    $setup = (int) $db->query('SELECT COUNT(*) FROM esm_users')->fetchColumn() === 0;
    echo json_encode(['setupRequired' => $setup, 'setupToken' => $setup ? $config['app']['setup_token'] : null, 'registrationKey' => $config['app']['registration_key']], JSON_THROW_ON_ERROR);
} catch (Throwable $error) {
    $message = $error instanceof PDOException ? 'Die lokale Datenbank ist nicht erreichbar oder ihre Einrichtung ist fehlgeschlagen.' : $error->getMessage();
    fwrite(STDERR, $message . PHP_EOL);
    exit(1);
}
