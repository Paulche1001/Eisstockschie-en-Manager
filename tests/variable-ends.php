<?php
declare(strict_types=1);
require dirname(__DIR__) . '/src/bootstrap.php';
use SSC\Database;
use SSC\TournamentService;
use SSC\AppError;
$config=require dirname(__DIR__).'/.qa/test-config.php';
if($config['database']['host']!=='127.0.0.1'||!str_starts_with($config['database']['name'],'esm_test_'))exit(1);
$db=new Database($config);$service=new TournamentService($db);$checks=0;
function ensure(bool $ok,string $message):void{global $checks;$checks++;if(!$ok)throw new RuntimeException($message);}
function fails(callable $work,int $status):void{try{$work();}catch(AppError $error){ensure($error->status===$status,'Fehlerstatus');return;}throw new RuntimeException('Ungültige Eingabe akzeptiert.');}
$db->query('INSERT INTO esm_users (username,password_hash) VALUES (?,?)',['variable_ends',password_hash(bin2hex(random_bytes(16)),PASSWORD_DEFAULT)]);$uid=(int)$db->pdo->lastInsertId();
foreach([0,31,1.5,null,'5']as$bad)fails(fn()=>$service->mutate('create',['name'=>'Ungültig','date'=>'2026-11-21','lanes'=>1,'teams'=>['A','B'],'endsPerMatch'=>$bad],$uid),422);
foreach(['round_robin','knockout']as$mode)foreach([1,2,4,5,6,30]as$count){
    $input=['name'=>"{$mode} {$count}",'date'=>'2026-11-21','lanes'=>1,'teams'=>['A','B'],'mode'=>$mode,'endsPerMatch'=>$count];
    $id=$service->mutate('create',$input,$uid)['id'];$read=fn()=>$service->snapshot($id,'',true)['data'];
    $s=$read();ensure($s['tournament']['ends_per_match']===$count,'Konfigurierte Anzahl gespeichert');
    $service->mutate('generate',['id'=>$id,'version'=>$s['tournament']['version']],$uid);$s=$read();
    ensure(count($s['matches'][0]['ends'])===$count,'Richtige Anzahl leerer Eingabedurchgänge');
    $service->mutate('start',['id'=>$id,'version'=>$s['tournament']['version']],$uid);$s=$read();$m=$s['matches'][0];
    fails(fn()=>$service->mutate('configure',$input+['id'=>$id,'version'=>$s['tournament']['version']],$uid),409);
    $partial=array_fill(0,$count,[null,null]);$partial[0]=[0,0];
    $service->mutate('score',['id'=>$id,'matchId'=>$m['id'],'matchVersion'=>$m['version'],'ends'=>$partial,'finish'=>false],$uid);
    $s=(new TournamentService(new Database($config)))->snapshot($id,'',true)['data'];$m=$s['matches'][0];
    ensure($m['ends']===$partial,'Zwischenstand mit richtiger Anzahl bleibt gespeichert');
    fails(fn()=>$service->mutate('score',['id'=>$id,'matchId'=>$m['id'],'matchVersion'=>$m['version'],'ends'=>array_fill(0,$count-1,[0,0]),'finish'=>true],$uid),422);
    $ends=array_fill(0,$count,[0,0]);$ends[0]=[3,0];$ends[$count-1]=[0,6];
    $service->mutate('score',['id'=>$id,'matchId'=>$m['id'],'matchVersion'=>$m['version'],'ends'=>$ends,'finish'=>true],$uid);$s=$read();$m=$s['matches'][0];
    if($mode==='round_robin')ensure($s['standings'][0]['id']===$m['b']&&$s['standings'][0]['wins']===1&&$s['standings'][0]['points']===6,'Alle regulären Durchgänge zählen, auch nach Nummer 3');
    else{
        ensure($s['placements'][0]['id']===$m['b'],'K.-o.-Sieger aus allen regulären Durchgängen');
        $tie=array_fill(0,$count,[0,0]);
        fails(fn()=>$service->mutate('score',['id'=>$id,'matchId'=>$m['id'],'matchVersion'=>$m['version'],'ends'=>$tie,'finish'=>true],$uid),422);
        $service->mutate('score',['id'=>$id,'matchId'=>$m['id'],'matchVersion'=>$m['version'],'ends'=>array_merge($tie,[[0,0],[0,5]]),'finish'=>true],$uid);$s=$read();$m=$s['matches'][0];
        ensure(count($m['ends'])===$count+2&&$s['placements'][0]['id']===$m['b'],'Entscheidungsdurchgänge folgen erst nach eingestellter Anzahl');
        $service->mutate('score',['id'=>$id,'matchId'=>$m['id'],'matchVersion'=>$m['version'],'ends'=>$ends,'finish'=>true],$uid);$s=$read();
        ensure(count($s['matches'][0]['ends'])===$count,'Überflüssige Entscheidungsdurchgänge beim Korrigieren entfernt');
    }
    $s=$read();$service->mutate('finish',['id'=>$id,'version'=>$s['tournament']['version']],$uid);$s=$read();
    $service->mutate('delete',['id'=>$id,'version'=>$s['tournament']['version'],'confirmName'=>$s['tournament']['name']],$uid);
}
$db->query('DELETE FROM esm_users WHERE id = ?',[$uid]);
echo "Variable Durchgänge bestanden: {$checks} Prüfungen, beide Modi mit 1/2/4/5/6/30 regulären Durchgängen, Persistenz und Korrekturen.",PHP_EOL;
