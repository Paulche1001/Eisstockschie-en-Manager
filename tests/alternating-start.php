<?php
declare(strict_types=1);
require dirname(__DIR__).'/src/bootstrap.php';
use SSC\Database;
use SSC\TournamentService;
$config=require dirname(__DIR__).'/.qa/test-config.php';
if($config['database']['host']!=='127.0.0.1'||!str_starts_with($config['database']['name'],'esm_test_'))exit(1);
$db=new Database($config);$service=new TournamentService($db);$checks=0;
function checkStart(bool $condition,string $message):void{global $checks;$checks++;if(!$condition)throw new RuntimeException($message);}
$db->query('INSERT INTO esm_users(username,password_hash) VALUES (?,?)',['alternating_'.bin2hex(random_bytes(5)),password_hash(bin2hex(random_bytes(12)),PASSWORD_DEFAULT)]);$uid=(int)$db->pdo->lastInsertId();
foreach(['round_robin','knockout']as$mode)foreach([1,2,3,4,5,30]as$count){
 $id=$service->mutate('create',['name'=>'Wechselnder Beginn','date'=>'2026-12-08','mode'=>$mode,'endsPerMatch'=>$count,'lanes'=>2,'teams'=>$mode==='round_robin'?['A','B','C','D']:['A','B']],$uid)['id'];
 $read=fn($private=true)=>$service->snapshot($id,'',$private)['data'];$s=$read();$service->mutate('generate',['id'=>$id,'version'=>$s['tournament']['version']],$uid);$s=$read();$service->mutate('start',['id'=>$id,'version'=>$s['tournament']['version']],$uid);$s=$read();
 $m=$s['matches'][0];$matchId=$m['id'];$match=fn($private=true)=>current(array_filter($read($private)['matches'],fn($v)=>$v['id']===$matchId));
 checkStart($m['startingTeam']===$m['a'],'Erstgenanntes Team beginnt den ersten Durchgang');
 $service->mutate('visibility',['id'=>$id,'version'=>$s['tournament']['version'],'hidden'=>true],$uid);
 $ends=array_fill(0,$count,[null,null]);
 for($i=0;$i<$count;$i++){
  $ends[$i]=[0,0];$service->mutate('score',['id'=>$id,'matchId'=>$matchId,'matchVersion'=>$m['version'],'ends'=>$ends,'finish'=>false],$uid);$m=$match();
  $expected=$i+1<$count||$mode==='knockout'?($i%2===0?$m['b']:$m['a']):null;
  checkStart($m['startingTeam']===$expected,'Nach jedem erfassten Durchgang wechselt das Startteam, auch bei 0:0');
  $public=$match(false);checkStart($public['startingTeam']===$expected&&$public['ends']===null,'Startteam auch ohne veroeffentlichte Punkte verfuegbar');
 }
 if($mode==='knockout'){
  $ends[]=[0,0];$service->mutate('score',['id'=>$id,'matchId'=>$matchId,'matchVersion'=>$m['version'],'ends'=>$ends,'finish'=>false],$uid);$m=$match();
  checkStart($m['startingTeam']===($count%2===0?$m['b']:$m['a']),'Startwechsel laeuft ueber Entscheidungsdurchgaenge weiter');
  $ends[]=[6,0];$service->mutate('score',['id'=>$id,'matchId'=>$matchId,'matchVersion'=>$m['version'],'ends'=>$ends,'finish'=>false],$uid);$m=$match();
  checkStart($m['startingTeam']===null,'Nach einer Entscheidung kein weiterer Spielbeginn');
 }else{
  $ends[0]=[null,null];$service->mutate('score',['id'=>$id,'matchId'=>$matchId,'matchVersion'=>$m['version'],'ends'=>$ends,'finish'=>false],$uid);$m=$match();
  checkStart($m['startingTeam']===$m['a'],'Leeren eines fruehen Durchgangs zeigt dessen urspruengliches Startteam');
  $ends[0]=[0,0];
 }
 $service->mutate('score',['id'=>$id,'matchId'=>$matchId,'matchVersion'=>$m['version'],'ends'=>$ends,'finish'=>true],$uid);$m=$match();checkStart($m['startingTeam']===null,'Abgeschlossene Begegnung kuendigt keinen weiteren Beginn an');
 $s=$read();$service->mutate('delete',['id'=>$id,'version'=>$s['tournament']['version'],'confirmName'=>'Wechselnder Beginn'],$uid);
}
$db->query('DELETE FROM esm_users WHERE id=?',[$uid]);
echo "Wechselndes Startteam bestanden: {$checks} Pruefungen, beide Modi mit 1/2/3/4/5/30 Durchgaengen, 0:0, Entscheidungsdurchgaenge und Ergebnissperre.",PHP_EOL;
