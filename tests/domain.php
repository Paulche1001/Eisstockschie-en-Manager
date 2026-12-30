<?php
declare(strict_types=1);
require dirname(__DIR__) . '/src/bootstrap.php';

use SSC\Rules;
use SSC\Scheduler;
use SSC\AppError;
use SSC\Auth;

$assertions = 0;
function check(bool $condition, string $message): void {
    global $assertions;
    $assertions++;
    if (!$condition) throw new RuntimeException($message);
}
function rejects(callable $work, string $message): void {
    try { $work(); } catch (AppError) { check(true, $message); return; }
    check(false, $message);
}

$allowed = ['0:0', '3:0', '5:0', '6:0', '0:3', '0:5', '0:6'];
for ($a = -1; $a <= 7; $a++) for ($b = -1; $b <= 7; $b++) check(Rules::validEnd([$a, $b]) === in_array("{$a}:{$b}", $allowed, true), 'Punktevalidierung');
foreach ([[null, null], [0, null], ['3', 0], [3.0, 0], [0, 0, 0], null] as $end) check(!Rules::validEnd($end), 'Ungültiger Typ');
rejects(fn() => Rules::validateEnds([[0, 0], [0, 0], [null, null]], true), 'Kein Abschluss mit fehlendem Durchgang');
check(Rules::validateEnds([[0, 0], [null, null], [null, null]], false)[0] === [0, 0], 'Null ist ein erfasstes Ergebnis');
check(Rules::totals([[6, 0], [0, 5], [3, 0]]) === [9, 5], 'Summen');
$teams = [['id' => 1, 'name' => 'A'], ['id' => 2, 'name' => 'B']];
$match = ['a' => 1, 'b' => 2, 'status' => 'completed', 'ends' => [[5, 0], [0, 3], [0, 3]]];
$rows = Rules::standings($teams, [$match]);
check($rows[0]['id'] === 2 && $rows[0]['wins'] === 1 && $rows[0]['points'] === 6, 'Gesamtsumme entscheidet');
$match['ends'] = [[6, 0], [0, 3], [0, 3]];
$rows = Rules::standings($teams, [$match]);
check($rows[0]['wins'] === 0 && $rows[1]['wins'] === 0 && $rows[0]['points'] === 6 && $rows[1]['points'] === 6, 'Unentschieden');
check($rows[0]['rank'] === 1 && $rows[1]['rank'] === 1, 'Geteilter Platz');
$match['status'] = 'live';
check(Rules::standings($teams, [$match])[0]['played'] === 0, 'Live-Ergebnisse zählen nicht');
$match['status'] = 'completed'; $match['ends'] = [[6, 0], [6, 0], [6, 0]];
check(Rules::standings($teams, [$match])[0]['id'] === 1, 'Korrektur ändert Sieger');
$match['ends'] = [[0, 3], [0, 3], [0, 3]];
check(Rules::standings($teams, [$match])[0]['id'] === 2, 'Erneute Korrektur');
rejects(fn() => Auth::password(str_repeat('ä', 6)), 'Mindestens zwölf Zeichen, nicht nur zwölf Bytes');
check(Auth::password(str_repeat('ü', 36)) === str_repeat('ü', 36), '72-Byte-Grenze einschließlich');
rejects(fn() => Auth::password(str_repeat('ü', 37)), 'Kein abgeschnittenes bcrypt-Passwort');

$scenarios = 0;
foreach (array_merge(range(2, 24), [64]) as $n) {
    $laneCases = array_unique(array_merge(range(1, min(8, intdiv($n, 2))), [min(32, $n)]));
    foreach ($laneCases as $lanes) {
        $ids = range(101, 100 + $n);
        $rounds = Scheduler::generate($ids, $lanes);
        $pairs = []; $appearances = array_fill_keys($ids, 0); $starts = array_fill_keys($ids, 0);
        $capacity = min($lanes, intdiv($n, 2));
        $minimum = max($n % 2 ? $n : $n - 1, (int) ceil($n * ($n - 1) / 2 / $capacity));
        check(count($rounds) === $minimum, "Minimale Rundenzahl bei {$n}/{$lanes}");
        foreach ($rounds as $games) {
            $usedTeams = []; $usedLanes = [];
            check(count($games) > 0 && count($games) <= $capacity, 'Bahnkapazität');
            foreach ($games as $game) {
                check($game['a'] < $game['b'], 'Kanonische Paarung');
                check(in_array($game['first'], [$game['a'], $game['b']], true), 'Eines der beiden Teams beginnt');
                $starts[$game['first']]++;
                $key = $game['a'] . ':' . $game['b'];
                check(!isset($pairs[$key]), 'Keine doppelte Paarung'); $pairs[$key] = true;
                foreach ([$game['a'], $game['b']] as $team) {
                    check(!isset($usedTeams[$team]), 'Kein Team gleichzeitig doppelt');
                    $usedTeams[$team] = true; $appearances[$team]++;
                }
                check(!isset($usedLanes[$game['lane']]) && $game['lane'] >= 1 && $game['lane'] <= $lanes, 'Eindeutige Bahn');
                $usedLanes[$game['lane']] = true;
            }
        }
        check(count($pairs) === intdiv($n * ($n - 1), 2), 'Alle Paarungen');
        foreach ($appearances as $count) check($count === $n - 1, 'Jedes Team gegen alle anderen');
        foreach ($starts as $count) check(abs(2 * $count - ($n - 1)) <= 1, 'Anfaenge pro Team ausgeglichen');
        check(max($starts) - min($starts) <= 1, 'Anfaenge zwischen allen Teams ausgeglichen');
        $scenarios++;
    }
}
foreach ([[[1], 1], [[1, 1], 2], [[1, 2], 0], [range(1, 65), 2]] as [$ids, $lanes]) rejects(fn() => Scheduler::generate($ids, $lanes), 'Ungültige Spielplankonfiguration');
echo "PHP-Fachtests bestanden: {$assertions} Prüfungen, {$scenarios} Spielplankonfigurationen (2–24 sowie 64 Teams, verschiedene Bahnen).", PHP_EOL;
