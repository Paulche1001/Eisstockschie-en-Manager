<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit(1);
require dirname(__DIR__) . '/src/bootstrap.php';
$config = require dirname(__DIR__) . '/.qa/test-config.php';
if ($config['database']['host'] !== '127.0.0.1' || !str_starts_with($config['database']['name'], 'esm_test_')) exit(1);
$db = new SSC\Database($config);
$db->query('UPDATE esm_login_attempts SET window_start = ?', [time() - 901]);
