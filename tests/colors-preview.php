<?php
declare(strict_types=1);
require dirname(__DIR__).'/src/bootstrap.php';
use SSC\Database;
use SSC\TournamentService;
use SSC\Scheduler;
use SSC\AppError;
$root=dirname(__DIR__);$config=require $root.'/.qa/test-config.php';
if($config['database']['host']!=='127.0.0.1'||!str_starts_with($config['database']['name'],'esm_test_'))exit(1);
$db=new Database($config);$service=new TournamentService($db);$checks=0;
function verifyColor(bool $value,string $message):void{global $checks;$checks++;if(!$value)throw new RuntimeException($message);}
function refuseColor(callable $work,int $status):void{try{$work();}catch(AppError $e){verifyColor($e->status===$status,'Erwarteter Fehlerstatus');return;}throw new RuntimeException('Farbaktion haette abgewiesen werden muessen.');}
$db->query('INSERT INTO esm_users(username,password_hash) VALUES (?,?)',['colors_'.bin2hex(random_bytes(5)),password_hash(bin2hex(random_bytes(12)),PASSWORD_DEFAULT)]);$uid=(int)$db->pdo->lastInsertId();
foreach(['round_robin','knockout']as$mode){
 $id=$service->mutate('create',['name'=>'Farben','date'=>'2026-12-08','lanes'=>3,'mode'=>$mode,'teams'=>['A','B','C','D','E','F']],$uid)['id'];$read=fn()=>$service->snapshot($id,'',true)['data'];
 $s=$read();$service->mutate('generate',['id'=>$id,'version'=>$s['tournament']['version']],$uid);$s=$read();$m=$s['matches'][0];
 refuseColor(fn()=>$service->mutate('colors',['id'=>$id,'matchId'=>$m['id'],'matchVersion'=>$m['version'],'colors'=>['green','pink']],$uid),409);
 $service->mutate('start',['id'=>$id,'version'=>$s['tournament']['version']],$uid);$s=$read();$m=$s['matches'][0];
 foreach(['green','pink','yellow','blue']as$color){
  $result=$service->mutate('colors',['id'=>$id,'matchId'=>$m['id'],'matchVersion'=>$m['version'],'colors'=>[$color,'blue']],$uid);$s=$read();$m=current(array_filter($s['matches'],fn($v)=>$v['id']===$m['id']));
  verifyColor($m['colors']===[$color,'blue'],'Farben in angezeigter Teamreihenfolge gespeichert');verifyColor($result['matchVersion']===$m['version'],'Farbversion bestaetigt');
  $raw=$db->one('SELECT color_a,color_b FROM esm_matches WHERE id=?',[$m['id']]);verifyColor(array_values($raw)===($m['a']>$m['b']?['blue',$color]:[$color,'blue']),'Kanonische Teamzuordnung beibehalten');
 }
 foreach([['red','blue'],['<script>','green'],[[],null],['green'],['a'=>'green','b'=>'blue']]as$colors)refuseColor(fn()=>$service->mutate('colors',['id'=>$id,'matchId'=>$m['id'],'matchVersion'=>$m['version'],'colors'=>$colors],$uid),422);
 refuseColor(fn()=>$service->mutate('colors',['id'=>$id,'matchId'=>$m['id'],'matchVersion'=>$m['version']-1,'colors'=>['pink','green']],$uid),409);
 $service->mutate('visibility',['id'=>$id,'version'=>$s['tournament']['version'],'hidden'=>true],$uid);$public=$service->snapshot($id)['data'];$pm=current(array_filter($public['matches'],fn($v)=>$v['id']===$m['id']));
 verifyColor($pm['colors']===['blue','blue']&&$pm['ends']===null,'Zuschauer sieht Farben auch bei verborgenen Ergebnissen');
 foreach($read()['matches']as$active)if($active['status']==='live')$service->mutate('score',['id'=>$id,'matchId'=>$active['id'],'matchVersion'=>$active['version'],'ends'=>[[6,0],[0,0],[0,0]],'finish'=>true],$uid);
 $s=$read();$old=current(array_filter($s['matches'],fn($v)=>$v['id']===$m['id']));$service->mutate('next',['id'=>$id,'version'=>$s['tournament']['version']],$uid);$s=$read();
 foreach($s['matches']as$next)if($next['round']===$s['tournament']['current_round'])verifyColor($next['colors']===[null,null],'Neue Runde beginnt neutral');
 refuseColor(fn()=>$service->mutate('colors',['id'=>$id,'matchId'=>$old['id'],'matchVersion'=>$old['version'],'colors'=>['pink','green']],$uid),409);
 $service->mutate('delete',['id'=>$id,'version'=>$s['tournament']['version'],'confirmName'=>'Farben'],$uid);
}
$cases=[];
foreach([2,3,4,5,6,9,16,64]as$n)foreach([1,2,32]as$lanes){
 $plan=Scheduler::generate(range(1,$n),$lanes);$cases[]=['n'=>$n,'lanes'=>$lanes,'mode'=>'round_robin','rounds'=>count($plan),'games'=>array_sum(array_map('count',$plan))];
 if($n===64&&$lanes===1)continue;
 $id=$service->mutate('create',['name'=>'Vorschau','date'=>'2026-12-08','lanes'=>$lanes,'mode'=>'knockout','teams'=>array_map(fn($i)=>'Team '.$i,range(1,$n))],$uid)['id'];$s=$service->snapshot($id,'',true)['data'];
 $service->mutate('generate',['id'=>$id,'version'=>$s['tournament']['version']],$uid);$s=$service->snapshot($id,'',true)['data'];
 $cases[]=['n'=>$n,'lanes'=>$lanes,'mode'=>'knockout','rounds'=>count($s['rounds']),'games'=>count(array_filter($s['bracket'],fn($node)=>$node['slot_order']>0))];
 $service->mutate('delete',['id'=>$id,'version'=>$s['tournament']['version'],'confirmName'=>'Vorschau'],$uid);
}
file_put_contents($root.'/.qa/v14-round-cases.json',json_encode($cases,JSON_THROW_ON_ERROR));
$db->query('DELETE FROM esm_users WHERE id=?',[$uid]);
echo "Farben bestanden: {$checks} Pruefungen; ".count($cases).' echte Spielplankonfigurationen fuer die Rundenvorschau vorbereitet.',PHP_EOL;
