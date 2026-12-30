<?php
declare(strict_types=1);
require dirname(__DIR__) . '/src/bootstrap.php';
use SSC\Database;
use SSC\TournamentService;
use SSC\Rules;
use SSC\AppError;
$config = require dirname(__DIR__) . '/.qa/test-config.php';
if (!str_starts_with($config['database']['name'], 'esm_test_') || $config['database']['host'] !== '127.0.0.1') exit(1);
$db = new Database($config); $service = new TournamentService($db); $checks = 0;
function verify(bool $condition, string $message): void { global $checks; $checks++; if (!$condition) throw new RuntimeException($message); }
function rejected(callable $work, int $code): void { try { $work(); } catch (AppError $error) { verify($error->status === $code, 'Erwarteter Fehlerstatus'); return; } throw new RuntimeException('Aktion hätte abgewiesen werden müssen.'); }
$db->query('INSERT INTO esm_users (username,password_hash) VALUES (?,?)', ['ko_test', password_hash(bin2hex(random_bytes(12)), PASSWORD_DEFAULT)]);
$uid = (int) $db->pdo->lastInsertId();
rejected(fn() => Rules::validateEnds([[6,0],[0,3],[0,3]], true, true), 422);
verify(Rules::validateEnds([[6,0],[0,3],[0,3],[0,0],[3,0]], true, true)[4] === [3,0], 'Mehrere Entscheidungsdurchgänge');
rejected(fn() => Rules::validateEnds([[6,0],[0,3],[0,3],[3,0],[0,0]], true, true), 422);
rejected(fn() => Rules::validateEnds([[6,0],[6,0],[6,0],[3,0]], true, true), 422);
rejected(fn() => Rules::validateEnds([[0,0],[0,0],[null,null],[3,0]], false, true), 422);
$cases = [[2,1],[3,1],[3,3],[4,1],[4,2],[5,2],[6,2],[7,3],[8,2],[9,2],[16,4],[17,3],[64,8]];
foreach ($cases as [$n,$lanes]) {
    $id = $service->mutate('create', ['name'=>"KO {$n}/{$lanes}",'date'=>'2026-11-21','lanes'=>$lanes,'mode'=>'knockout','teams'=>array_map(fn($x)=>'Team '.$x,range(1,$n))],$uid)['id'];
    $read = fn($admin=false)=>$service->snapshot($id,'',$admin)['data'];
    $s=$read(); $service->mutate('generate',['id'=>$id,'version'=>$s['tournament']['version']],$uid);
    $s=$read();
    verify(count(array_filter($s['bracket'],fn($x)=>$x['stage']===1&&$x['status']==='bye'))===(2**(int)ceil(log($n,2))-$n),'Korrekte Freilose');
    $service->mutate('start',['id'=>$id,'version'=>$s['tournament']['version']],$uid);
    $guard = 0; $old = null; $startBalance = [];
    while (true) {
        if (++$guard>100) throw new RuntimeException('Zu viele Spielrunden');
        $s=$read(); $active=array_values(array_filter($s['matches'],fn($m)=>$m['status']==='live'));
        verify(count($active)>0 && count($active)<=$lanes,'Aktive Bahnkapazität');
        $used=[];
        foreach ($active as $match) {
            verify(($startBalance[$match['a']]??0)<=($startBalance[$match['b']]??0),'K.-o.-Startrecht gleicht bisherige Anfaenge aus');
            $startBalance[$match['a']]=($startBalance[$match['a']]??0)+1;
            $startBalance[$match['b']]=($startBalance[$match['b']]??0)-1;
            foreach ([$match['a'],$match['b']] as $team) { verify(!isset($used[$team]),'Team nur einmal gleichzeitig'); $used[$team]=true; }
            $service->mutate('score',['id'=>$id,'matchId'=>$match['id'],'matchVersion'=>$match['version'],'ends'=>[[6,0],[0,3],[0,3],[0,0],[3,0]],'finish'=>true],$uid);
            $old ??= $match;
        }
        $s=$read();
        if ($s['tournament']['current_round']===count($s['rounds'])) { $service->mutate('finish',['id'=>$id,'version'=>$s['tournament']['version']],$uid); break; }
        $service->mutate('next',['id'=>$id,'version'=>$s['tournament']['version']],$uid);
    }
    $s=$read();
    verify(count($s['matches'])===$n-1+($n>=4?1:0),'Korrekte Spielzahl einschließlich Platz 3');
    verify(count($s['placements'])===min(4,$n),'Platzierungen');
    verify(count(array_unique(array_column($s['placements'],'id')))===count($s['placements']),'Keine doppelten Platzierungen');
    verify(in_array($id,array_column($s['archives'],'id'),true)&&!in_array($id,array_column($s['tournaments'],'id'),true),'Abgeschlossenes Turnier nur im Archiv');
    if ($n>=4) {
        $m=current(array_filter($s['matches'],fn($m)=>$m['id']===$old['id']));
        rejected(fn()=>$service->mutate('score',['id'=>$id,'matchId'=>$m['id'],'matchVersion'=>$m['version'],'ends'=>[[0,6],[0,6],[0,6]],'finish'=>true],$uid),409);
        $service->mutate('score',['id'=>$id,'matchId'=>$m['id'],'matchVersion'=>$m['version'],'ends'=>[[6,0],[6,0],[6,0]],'finish'=>true],$uid);
    }
    $s=$read();
    $service->mutate('visibility',['id'=>$id,'version'=>$s['tournament']['version'],'hidden'=>true],$uid);
    $public=$read(); $private=$read(true);
    verify($public['standings']===[]&&$public['bracket']===[]&&$public['placements']===[]&&$public['matches']===[],'Verborgene Ergebnisse auch aus Archivdaten entfernt');
    verify(count($private['bracket'])>0&&count($private['placements'])>0,'Spielleitung behält Ergebnisse');
    $s=$read(true);$service->mutate('delete',['id'=>$id,'version'=>$s['tournament']['version'],'confirmName'=>$s['tournament']['name']],$uid);
}
$db->query('DELETE FROM esm_users WHERE id = ?',[$uid]);
echo "K.-o.-Integration bestanden: {$checks} Prüfungen in ".count($cases).' Turnieren, Freilose, Platz 3, Entscheidungsdurchgänge, Korrektursperre, Archiv und Ergebnisschutz.',PHP_EOL;
