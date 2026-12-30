<?php
declare(strict_types=1);
// Auf IONOS kann app-path.php auf das nicht öffentliche Anwendungsverzeichnis zeigen.
$esmRoot = is_file(__DIR__ . '/app-path.php') ? require __DIR__ . '/app-path.php' : dirname(__DIR__);
if (!is_string($esmRoot) || !is_file($esmRoot . '/src/bootstrap.php')) {
    http_response_code(503);
    header('Content-Type: text/plain; charset=utf-8');
    exit('Der Anwendungspfad ist noch nicht eingerichtet. Bitte die IONOS-Anleitung verwenden.');
}
require_once $esmRoot . '/src/bootstrap.php';
unset($esmRoot);
