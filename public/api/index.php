<?php
declare(strict_types=1);
require dirname(__DIR__) . '/boot.php';

esm_headers();
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
ini_set('display_errors', '0');

function respond(array $data, int $status = 200): never
{
    http_response_code($status);
    echo json_encode($data, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

try {
    $config = esm_config();
    if (($config['app']['require_https'] ?? true) && !esm_https()) throw new SSC\AppError('Die Anwendung benötigt eine sichere HTTPS-Verbindung.', 400);
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    $action = $_GET['action'] ?? 'state';
    if (!is_string($action)) throw new SSC\AppError('Ungültige Aktion.', 400);
    if (!in_array($method, ['GET', 'POST'], true)) { header('Allow: GET, POST'); throw new SSC\AppError('Diese HTTP-Methode ist nicht erlaubt.', 405); }
    $db = new SSC\Database($config);
    $service = new SSC\TournamentService($db);
    if ($method === 'GET' && in_array($action, ['state', 'admin_state'], true)) {
        $admin = $action === 'admin_state';
        if ($admin) { (new SSC\Auth($db, $config))->requireUser(); session_write_close(); }
        $id = $_GET['id'] ?? null;
        if ($id !== null && (!is_string($id) || !ctype_digit($id) || (int) $id < 1)) throw new SSC\AppError('Ungültige Turnierkennung.', 400);
        $snapshot = $service->snapshot($id === null ? null : (int) $id, $_SERVER['HTTP_IF_NONE_MATCH'] ?? '', $admin);
        header('ETag: ' . $snapshot['etag']);
        header('Cache-Control: no-store');
        if ($snapshot['notModified'] ?? false) { http_response_code(304); exit; }
        respond($snapshot['data']);
    }
    $auth = new SSC\Auth($db, $config);
    if ($method === 'GET' && $action === 'session') respond($auth->info());
    if ($method !== 'POST') throw new SSC\AppError('Unbekannte Leseaktion.', 404);
    if (!str_starts_with(strtolower($_SERVER['CONTENT_TYPE'] ?? ''), 'application/json')) throw new SSC\AppError('Bitte JSON-Daten senden.', 415);
    if ((int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > 65536) throw new SSC\AppError('Die Anfrage ist zu groß.', 413);
    $raw = file_get_contents('php://input', false, null, 0, 65537);
    if ($raw === false || strlen($raw) > 65536) throw new SSC\AppError('Die Anfrage ist zu groß.', 413);
    try { $input = json_decode($raw, true, 32, JSON_THROW_ON_ERROR); }
    catch (JsonException) { throw new SSC\AppError('Die JSON-Daten sind ungültig.', 400); }
    if (!is_array($input) || !str_starts_with(ltrim($raw), '{')) throw new SSC\AppError('Bitte ein JSON-Objekt senden.', 400);
    $auth->csrf();
    if ($action === 'login') respond($auth->login($input));
    if ($action === 'setup') respond($auth->setup($input), 201);
    if ($action === 'register') respond($auth->register($input), 201);
    if ($action === 'logout') respond($auth->logout());
    $user = $auth->requireUser();
    session_write_close();
    respond($service->mutate($action, $input, $user['id']), $action === 'create' ? 201 : 200);
} catch (SSC\AppError $error) {
    respond(['error' => $error->getMessage()] + $error->details, $error->status);
} catch (PDOException $error) {
    if ($error->getCode() === '23000' && (int) ($error->errorInfo[1] ?? 0) === 1062) respond(['error' => 'Dieser Name oder diese Zuordnung ist bereits vergeben. Bitte die Eingabe prüfen.'], 422);
    $reference = bin2hex(random_bytes(4));
    error_log('Eisstock ' . $reference . ': ' . $error);
    respond(['error' => 'Die Datenbank ist derzeit nicht erreichbar oder noch nicht eingerichtet. Referenz: ' . $reference], 503);
} catch (Throwable $error) {
    $reference = bin2hex(random_bytes(4));
    error_log('Eisstock ' . $reference . ': ' . $error);
    respond(['error' => 'Die Anfrage konnte nicht verarbeitet werden. Referenz: ' . $reference], 500);
}
