<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
echo 'secret: ', bin2hex(random_bytes(32)), PHP_EOL;
echo 'setup_token: ', bin2hex(random_bytes(32)), PHP_EOL;
echo 'registration_key: ', bin2hex(random_bytes(32)), PHP_EOL;
