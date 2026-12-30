<?php
declare(strict_types=1);
// Nur für lokale Tests mit PHPs eingebautem Webserver, einschließlich Unterpfad.
$root = dirname(__DIR__) . '/public';
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$prefix = str_starts_with($path, '/eisstock/') ? '/eisstock/' : '/';
$relative = substr($path, strlen($prefix));
if ($relative === '' || $relative === 'index.php') {
    $_SERVER['SCRIPT_NAME'] = $prefix . 'index.php';
    require $root . '/index.php';
} elseif ($relative === 'api/index.php') {
    $_SERVER['SCRIPT_NAME'] = $prefix . 'api/index.php';
    require $root . '/api/index.php';
} elseif (str_starts_with($relative, 'assets/')) {
    $file = realpath($root . '/' . $relative);
    $assets = realpath($root . '/assets') . DIRECTORY_SEPARATOR;
    $mime = ['js' => 'text/javascript', 'css' => 'text/css', 'png' => 'image/png', 'svg' => 'image/svg+xml'];
    $extension = strtolower(pathinfo($file ?: '', PATHINFO_EXTENSION));
    if ($file && str_starts_with($file, $assets) && is_file($file) && isset($mime[$extension])) {
        header('Content-Type: ' . $mime[$extension]); readfile($file);
    } else http_response_code(404);
} else http_response_code(404);
