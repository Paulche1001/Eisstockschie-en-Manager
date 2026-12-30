<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require dirname(__DIR__) . '/src/bootstrap.php';
try {
    $action = $argv[1] ?? '';
    $username = SSC\Auth::username($argv[2] ?? null);
    if (!in_array($action, ['create', 'reset'], true)) throw new SSC\AppError('Aufruf: php bin/user.php create|reset BENUTZERNAME. Passwort nur über Standardeingabe übergeben.');
    $password = SSC\Auth::password(rtrim(stream_get_contents(STDIN, 1024), "\r\n"));
    $db = new SSC\Database(esm_config());
    $hash = password_hash($password, PASSWORD_DEFAULT);
    if ($action === 'create') $db->query('INSERT INTO esm_users (username, password_hash) VALUES (?, ?)', [$username, $hash]);
    else {
        $user = $db->one('SELECT id FROM esm_users WHERE username = ?', [$username]);
        if (!$user) throw new SSC\AppError('Dieses Spielleiterkonto wurde nicht gefunden.');
        $db->query('UPDATE esm_users SET password_hash = ?, active = 1 WHERE id = ?', [$hash, $user['id']]);
    }
    echo $action === 'create' ? 'Spielleiterkonto angelegt.' : 'Passwort zurückgesetzt.', PHP_EOL;
} catch (SSC\AppError $error) {
    fwrite(STDERR, $error->getMessage() . PHP_EOL); exit(1);
} catch (Throwable) {
    fwrite(STDERR, 'Konto konnte nicht geändert werden. Konfiguration und eindeutigen Benutzernamen prüfen.' . PHP_EOL); exit(1);
}
