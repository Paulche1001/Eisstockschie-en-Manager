<?php
declare(strict_types=1);

spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'SSC\\')) {
        $file = __DIR__ . '/' . substr($class, 4) . '.php';
        if (is_file($file)) require $file;
    }
});

function esm_config(): array
{
    static $config;
    if ($config !== null) return $config;
    $file = getenv('EISSTOCK_CONFIG') ?: dirname(__DIR__) . '/config/local.php';
    if (!is_file($file)) throw new SSC\AppError('Die Anwendung ist noch nicht eingerichtet. Bitte die Installationsanleitung verwenden.', 503);
    $config = require $file;
    if (!is_array($config) || !isset($config['database'], $config['app']) ||
        strlen($config['app']['secret'] ?? '') < 64 || str_starts_with($config['app']['secret'] ?? '', 'HIER_')) {
        throw new SSC\AppError('Die Anwendungskonfiguration ist unvollständig.', 503);
    }
    date_default_timezone_set($config['app']['timezone'] ?? 'Europe/Berlin');
    return $config;
}

function esm_headers(): void
{
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: same-origin');
    header('X-Frame-Options: SAMEORIGIN');
    header("Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'self'; base-uri 'self'; form-action 'self'; object-src 'none'");
    header('Permissions-Policy: camera=(), microphone=(), geolocation=()');
    if (esm_https()) header('Strict-Transport-Security: max-age=31536000');
}

function esm_https(): bool
{
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (int) ($_SERVER['SERVER_PORT'] ?? 0) === 443;
}
