<?php
declare(strict_types=1);
require dirname(__DIR__) . '/src/bootstrap.php';
use SSC\Database;
use SSC\TournamentService;
use SSC\AppError;

$config = require dirname(__DIR__) . '/.qa/test-config.php';
if ($config['database']['host'] !== '127.0.0.1' || !str_starts_with($config['database']['name'], 'esm_test_')) throw new RuntimeException('Nur eine isolierte lokale Testdatenbank ist erlaubt.');
$db = new Database($config);
$service = new TournamentService($db);
$checks = 0;
function expect(bool $condition, string $message): void { global $checks; $checks++; if (!$condition) throw new RuntimeException($message); }
function denied(callable $work, int $status, string $message): void {
    try { $work(); } catch (AppError $error) { expect($error->status === $status, $message . ' (Status)'); return; }
    expect(false, $message);
}
$db->query('INSERT INTO esm_users (username, password_hash) VALUES (?, ?)', ['integration', password_hash(bin2hex(random_bytes(12)), PASSWORD_DEFAULT)]);
$userId = (int) $db->pdo->lastInsertId();
foreach ([[6, 2], [5, 2], [4, 1], [3, 8], [2, 1]] as [$count, $lanes]) {
    $id = $service->mutate('create', ['name' => "Integration {$count}/{$lanes}", 'date' => '2026-11-21', 'lanes' => $lanes, 'teams' => array_map(fn($n) => 'Team ' . $n, range(1, $count))], $userId)['id'];
    $read = fn() => $service->snapshot($id)['data'];
    $state = $read();
    denied(fn() => $service->mutate('start', ['id' => $id, 'version' => $state['tournament']['version']], $userId), 422, 'Kein Start ohne Spielplan');
    $service->mutate('generate', ['id' => $id, 'version' => $state['tournament']['version']], $userId);
    $state = $read();
    expect(count($state['matches']) === intdiv($count * ($count - 1), 2), 'Alle Paarungen in DB');
    $planned = $state['matches'][0];
    $service->mutate('assign_lane', ['id' => $id, 'matchId' => $planned['id'], 'matchVersion' => $planned['version'], 'lane' => $lanes], $userId);
    $state = $read();
    expect(count(array_unique(array_map(fn($m) => $m['round'] . ':' . $m['lane'], $state['matches']))) === count($state['matches']), 'Bahntausch ohne Konflikt');
    $service->mutate('start', ['id' => $id, 'version' => $state['tournament']['version']], $userId);
    $state = $read();
    $first = $state['matches'][0];
    denied(fn() => $service->mutate('next', ['id' => $id, 'version' => $state['tournament']['version']], $userId), 409, 'Kein vorzeitiger Rundenstart');
    denied(fn() => $service->mutate('finish', ['id' => $id, 'version' => $state['tournament']['version']], $userId), 409, 'Kein vorzeitiger Abschluss');
    denied(fn() => $service->mutate('score', ['id' => $id, 'matchId' => $first['id'], 'matchVersion' => $first['version'], 'ends' => [[3, 3], [0, 0], [0, 0]], 'finish' => true], $userId), 422, 'Ungültige Punkte nicht gespeichert');
    expect($read()['matches'][0]['ends'][0] === [null, null], 'Rollback ungültiger Eingabe');
    $service->mutate('score', ['id' => $id, 'matchId' => $first['id'], 'matchVersion' => $first['version'], 'ends' => [[0, 0], [null, null], [null, null]], 'finish' => false], $userId);
    $fresh = new TournamentService(new Database($config));
    $state = $fresh->snapshot($id)['data'];
    expect($state['matches'][0]['ends'] === [[0, 0], [null, null], [null, null]], 'Zwischenstand bleibt über neue DB-Verbindung erhalten');
    expect(array_sum(array_column($state['standings'], 'played')) === 0, 'Zwischenstand zählt nicht zur Tabelle');
    denied(fn() => $service->mutate('score', ['id' => $id, 'matchId' => $first['id'], 'matchVersion' => $first['version'], 'ends' => [[6, 0], [0, 0], [0, 0]], 'finish' => true], $userId), 409, 'Veraltete Ergebniseingabe abgewiesen');
    $first = $state['matches'][0];
    denied(fn() => $service->mutate('assign_lane', ['id' => $id, 'matchId' => $first['id'], 'matchVersion' => $first['version'], 'lane' => 1], $userId), 409, 'Kein Bahnwechsel nach Ergebnis');
    $service->mutate('pause', ['id' => $id, 'version' => $state['tournament']['version']], $userId);
    $state = $read();
    denied(fn() => $service->mutate('configure', ['id' => $id, 'version' => $state['tournament']['version']], $userId), 409, 'Keine Teamänderung während laufendem Turnier');
    $service->mutate('resume', ['id' => $id, 'version' => $state['tournament']['version']], $userId);
    // Play every round to verify lifecycle and persistent scoring end to end.
    while (true) {
        $state = $read();
        foreach ($state['matches'] as $match) {
            if ($match['status'] !== 'live') continue;
            $service->mutate('score', ['id' => $id, 'matchId' => $match['id'], 'matchVersion' => $match['version'], 'ends' => [[6, 0], [0, 3], [0, 3]], 'finish' => true], $userId);
        }
        $state = $read();
        $last = $state['tournament']['current_round'] === count($state['rounds']);
        $service->mutate($last ? 'finish' : 'next', ['id' => $id, 'version' => $state['tournament']['version']], $userId);
        if ($last) break;
    }
    $state = $read();
    expect($state['tournament']['status'] === 'completed', 'Turnierabschluss');
    foreach ($state['standings'] as $row) expect($row['played'] === $count - 1 && $row['wins'] === 0 && $row['points'] === 6 * ($count - 1) && $row['rank'] === 1, 'Geteilte Platzierung bei identischen Ergebnissen');
    $first = $state['matches'][0];
    $service->mutate('score', ['id' => $id, 'matchId' => $first['id'], 'matchVersion' => $first['version'], 'ends' => [[6, 0], [3, 0], [0, 0]], 'finish' => true], $userId);
    $state = $read();
    expect($state['standings'][0]['id'] === $first['a'] && $state['standings'][0]['wins'] === 1, 'Korrektur nach Turnierabschluss');
    expect((int) $db->query('SELECT COUNT(*) FROM esm_result_changes WHERE match_id = ?', [$first['id']])->fetchColumn() >= 3, 'Korrekturvermerke gespeichert');
    $snapshot = $service->snapshot($id);
    expect($service->snapshot($id, $snapshot['etag'])['notModified'], 'ETag unveränderter Stand');
    denied(fn() => $service->mutate('delete', ['id' => $id, 'version' => $state['tournament']['version'], 'confirmName' => 'falsch'], $userId), 422, 'Löschung braucht Turniername');
    $service->mutate('delete', ['id' => $id, 'version' => $state['tournament']['version'], 'confirmName' => $state['tournament']['name']], $userId);
    foreach (['esm_teams', 'esm_rounds', 'esm_lanes', 'esm_matches'] as $table) expect((int) $db->query("SELECT COUNT(*) FROM {$table} WHERE tournament_id = ?", [$id])->fetchColumn() === 0, 'Turnierabhängige Daten sauber entfernt');
}
$db->query('DELETE FROM esm_users WHERE id = ?', [$userId]);
echo "Datenbank-Integration bestanden: {$checks} Prüfungen, fünf vollständige Turniere, Persistenz, Korrekturen und Konfliktschutz.", PHP_EOL;
