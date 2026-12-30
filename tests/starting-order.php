<?php
declare(strict_types=1);
require dirname(__DIR__) . '/src/bootstrap.php';
use SSC\Database;
use SSC\TournamentService;
use SSC\Scheduler;
$config = require dirname(__DIR__) . '/.qa/test-config.php';
if ($config['database']['host'] !== '127.0.0.1' || !str_starts_with($config['database']['name'], 'esm_test_')) exit(1);
$db = new Database($config); $service = new TournamentService($db); $checks = 0;
function ensure(bool $condition, string $message): void { global $checks; $checks++; if (!$condition) throw new RuntimeException($message); }
// Nonconsecutive, unsorted IDs must not affect the balance.
foreach (range(2,64) as $n) {
    $ids = array_map(static fn($i) => 1000 + 7*$i, range(1,$n));
    shuffle($ids); $counts = array_fill_keys($ids,0);
    foreach (Scheduler::generate($ids, min(32,intdiv($n,2))) as $round) foreach ($round as $game) $counts[$game['first']]++;
    foreach ($counts as $count) ensure(abs(2*$count-($n-1))<=1,'Startrecht fuer alle Teamzahlen ausgeglichen');
}
$db->query('INSERT INTO esm_users (username,password_hash) VALUES (?,?)',['starts_'.bin2hex(random_bytes(4)),password_hash(bin2hex(random_bytes(12)),PASSWORD_DEFAULT)]);
$uid = (int)$db->pdo->lastInsertId();
$id = $service->mutate('create',['name'=>'Startrecht','date'=>'2026-11-22','lanes'=>3,'teams'=>['A','B','C','D','E','F']],$uid)['id'];
$read = fn() => $service->snapshot($id,'',true)['data'];
$s=$read();$service->mutate('generate',['id'=>$id,'version'=>$s['tournament']['version']],$uid);
$s=$read();$counts=array_fill_keys(array_column($s['teams'],'id'),0);
foreach($s['matches'] as $m)$counts[$m['a']]++;
ensure(min($counts)===2&&max($counts)===3,'Gespeicherter Spielplan mit sechs Teams: zwei oder drei Anfaenge');
$service->mutate('start',['id'=>$id,'version'=>$s['tournament']['version']],$uid);
$reversed=null;
while(!$reversed){
    $s=$read();
    foreach($s['matches'] as $m)if($m['status']==='live'){
        $result=$service->mutate('score',['id'=>$id,'matchId'=>$m['id'],'matchVersion'=>$m['version'],'ends'=>[[6,0],[0,3],[5,0]],'finish'=>false],$uid);
        ensure($result['matchVersion']===$m['version']+1,'Bestaetigte Versionsnummer fuer Folgespeicherungen');
        $saved=current(array_filter($read()['matches'],fn($v)=>$v['id']===$m['id']));
        ensure($saved['ends']===[[6,0],[0,3],[5,0]],'Punkteseiten nach dem Speichern identisch');
        $service->mutate('score',['id'=>$id,'matchId'=>$m['id'],'matchVersion'=>$saved['version'],'ends'=>$saved['ends'],'finish'=>true],$uid);
        if($m['a']>$m['b']){
            $raw=$db->one('SELECT score_a,score_b FROM esm_match_ends WHERE match_id=? AND number=1',[$m['id']]);
            ensure((int)$raw['score_a']===0&&(int)$raw['score_b']===6,'Umgekehrte Anzeige speichert kanonisch fuer das richtige Team');
            $reversed=$m;
        }
    }
    if(!$reversed){$s=$read();$service->mutate('next',['id'=>$id,'version'=>$s['tournament']['version']],$uid);}
}
$s=$read();$winner=current(array_filter($s['standings'],fn($row)=>$row['id']===$reversed['a']));
ensure($winner['wins']>=1&&$winner['points']>=11,'Startendes Team behaelt seinen Sieg und seine Punkte');
$service->mutate('visibility',['id'=>$id,'version'=>$s['tournament']['version'],'hidden'=>true],$uid);
$public=$service->snapshot($id)['data'];
foreach($public['matches'] as $match){ensure($match['ends']===null,'Startrecht verraet keine verborgenen Punkte');$stored=current(array_filter($s['matches'],fn($v)=>$v['id']===$match['id']));ensure($stored['a']===$match['a'],'Erstnennung bleibt auch bei verborgenen Ergebnissen gleich');}
$s=$read();$service->mutate('delete',['id'=>$id,'version'=>$s['tournament']['version'],'confirmName'=>'Startrecht'],$uid);
$db->query('DELETE FROM esm_users WHERE id=?',[$uid]);
echo "Startrecht bestanden: {$checks} Pruefungen, 2–64 Teams, gespeicherte Reihenfolge, Punkteseiten, Siege, Versionen und Ergebnissperre.",PHP_EOL;
