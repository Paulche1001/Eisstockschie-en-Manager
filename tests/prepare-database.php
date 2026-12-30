<?php
declare(strict_types=1);
// Ausschließlich lokale Testinfrastruktur. Erzeugt eine neue isolierte Test-DB.
if (PHP_SAPI !== 'cli') exit(1);
$root = dirname(__DIR__);
$configPath = $root . '/.qa/test-config.php';
$name = 'esm_test_' . bin2hex(random_bytes(5));
$user = 'esm_' . bin2hex(random_bytes(5));
$password = bin2hex(random_bytes(24));
$pdo = new PDO('mysql:host=127.0.0.1;port=33079;charset=utf8mb4', 'root', '', [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
$pdo->exec("CREATE DATABASE `{$name}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
$pdo->exec('CREATE USER ' . $pdo->quote($user) . "@'127.0.0.1' IDENTIFIED BY " . $pdo->quote($password));
$pdo->exec('GRANT ALL ON `' . $name . '`.* TO ' . $pdo->quote($user) . "@'127.0.0.1'");
$pdo->exec('USE `' . $name . '`');
$schema = file_get_contents($root . '/database/schema.sql');
// Schema contains no procedures or semicolons in string literals.
foreach (explode(';', preg_replace('/^--.*$/m', '', $schema)) as $sql) if (trim($sql) !== '') $pdo->exec($sql);
$config = [
    'database' => ['host' => '127.0.0.1', 'port' => 33079, 'name' => $name, 'user' => $user, 'password' => $password],
    'app' => ['require_https' => false, 'timezone' => 'Europe/Berlin', 'secret' => bin2hex(random_bytes(32)), 'setup_token' => bin2hex(random_bytes(32)), 'registration_key' => bin2hex(random_bytes(32)), 'session_idle_seconds' => 7200, 'session_max_seconds' => 43200],
];
file_put_contents($configPath, "<?php\nreturn " . var_export($config, true) . ";\n");
echo 'Separate lokale Testdatenbank und Schema eingerichtet.', PHP_EOL;
