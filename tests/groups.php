<?php
declare(strict_types=1);
use SSC\{AppError,Database,TournamentService,GroupFormat};
require dirname(__DIR__).'/src/bootstrap.php';
$config = require dirname(__DIR__).'/.qa/test-config.php';
if ($config['database']['host'] !== '127.0.0.1' || !str_starts_with($config['database']['name'],'esm_test_')) exit(1);
$db = new Database($config);
$service = new TournamentService($db);
$db->query('INSERT INTO esm_users(username,password_hash) VALUES (?,?)',['groups_'.bin2hex(random_bytes(5)),'!']);
$user = (int)$db->pdo->lastInsertId();
$checks = 0;
function check(bool $ok, string $reason): void {
    global $checks;
    $checks++;
    if (!$ok) throw new RuntimeException($reason);
}
function denied(callable $fn): AppError {
    try { $fn(); } catch (AppError $e) { check(true,'abgelehnt'); return $e; }
    throw new RuntimeException('Aktion hätte abgelehnt werden müssen');
}
function orders(array $ties): array {
    $orders=[];
    foreach ($ties as $tie) $orders[$tie['key']]=array_reverse($tie['ids']);
    return $orders;
}
function score(array $m, array $end, ?int $shootout=null): array {
    return ['matchId'=>$m['id'], 'matchVersion'=>$m['version'], 'ends'=>[$end], 'finish'=>true, 'shootout'=>$shootout];
}
function slot(array $s,string $key): array {return array_column($s['matches'],null,'slot')[$key];}
denied(fn()=>GroupFormat::checkSize(9));
foreach ([8=>[12,18,9],10=>[20,25,13],12=>[18,26,13]] as $n=>[$games,$total,$rounds]) {
    foreach (range(1,32) as $lanes) {
        [$state,$plan] = GroupFormat::draw(range(1,$n),$lanes);
        $seen=[];
        foreach ($plan as $round) {
            $playing=[];
            foreach ($round as $game) {
                $playing[]=$game['a']; $playing[]=$game['b'];
                $seen[$game['a'].'-'.$game['b']]=1;
            }
            check(count($playing)===count(array_unique($playing)) && count($round)<=$lanes,'Doppelbelegung');
        }
        check(count($seen)===$games && count($plan)===max($n===10?5:3,(int)ceil($games/$lanes)),'Gruppenplan');
        foreach($state['groups'] as $members) foreach($members as $a) foreach($members as $b) if($a<$b) check(isset($seen["$a-$b"]),'Fehlende Paarung');
        $slots=$state['slots'];
        foreach ($slots as $s) check($s['lane'] <= $lanes && $s['round'] <= $slots['P1']['round'],'Endrunde');
        if($n!==10) check($slots['H2']['round']<$slots['P3']['round'],'Reihenfolge');
    }
    foreach ([2,1,3,6] as $lanes) {
        $id=$service->mutate('create',['mode'=>'groups','teams'=>array_map(fn($i)=>"Team $i",range(1,$n)),'endsPerMatch'=>1,'lanes'=>$lanes,'name'=>"Gruppe $n",'date'=>'2026-12-19'],$user)['id'];
        $read=fn()=>$service->snapshot($id,'',true)['data'];
        $act=fn($action,$input=[])=>$service->mutate($action,$input+['id'=>$id,'version'=>$read()['tournament']['version']],$user);
        $act('generate');
        $act('generate',['confirmReset'=>true]);
        $s=$read();
        check($s===$read() && count($s['group']['tables'])===($n===12?3:2),'Auslosung');
        if ($lanes===2) {
            check($s['group']['totalRounds']===$rounds,'Runden');
            foreach ($s['matches'] as $m) check($m['label']==='Gruppe '.chr(65+($m['round']-1)%count($s['group']['tables'])),'Gruppenwechsel');
        }
        $act('start');
        denied(fn()=>$act('finals'));
        denied(fn()=>$act('next'));
        while (!($s=$read())['group']['complete']) {
            foreach ($s['matches'] as $m) if ($m['status']==='live') {
                $end=$lanes===2 ? [0,0] : ($m['a']<$m['b']?[6,0]:[0,6]);
                $act('score',score($m,$end));
            }
            if (!$read()['group']['complete']) $act('next');
        }
        denied(fn()=>$act('finish'));
        if ($lanes===2) {
            denied(fn()=>$act('finals'));
            check(count($s['group']['ties'][0]['ids'])===($n===10?5:4),'Mehrfachgleichstand');
            denied(fn()=>$act('decide',['orders'=>[]]));
        }
        while (($ties=$read()['group']['ties'])) $act('decide',['orders'=>orders($ties)]);
        $s=$read(); $g=$s['group']; $tables=$g['tables'];
        check($g['ready'],'Freigabe');
        if ($n===12) {
            check(array_column($g['ranking'],'groupRank')===[1,1,1,2,2,2,3,3,3,4,4,4],'Vorrang');
            $ids=array_column($g['ranking'],'id');
            check($g['slots']['H1']['pair']===[$ids[0],$ids[3]] && $g['slots']['H2']['pair']===[$ids[1],$ids[2]],'Halbfinals');
        } elseif ($n===8) {
            check($g['slots']['H1']['pair']===[$tables['A'][0]['id'],$tables['B'][1]['id']] && $g['slots']['H2']['pair']===[$tables['A'][1]['id'],$tables['B'][0]['id']],'Kreuz');
        } else foreach ($g['slots'] as $key=>$slot) {
            $i=intdiv((int)substr($key,1),2);
            check($slot['pair']===[$tables['A'][$i]['id'],$tables['B'][$i]['id']],'Gleiche Plätze');
        }
        $act('finals');
        denied(fn()=>$act('finals'));
        denied(fn()=>$act('finals',['version'=>$s['tournament']['version']]));
        $firstGame=current(array_filter($read()['matches'],fn($m)=>$m['status']==='live'));
        if ($lanes>1) $act('assign_lane',['matchId'=>$firstGame['id'],'matchVersion'=>$firstGame['version'],'lane'=>1]);
        if ($n!==10) check($read()['group']['slots']['P1']['pair']===[null,null],'Platzhalter');
        while (!($s=$read())['placements']) {
            foreach ($s['matches'] as $m) if ($m['status']==='live') {
                denied(fn()=>$act('score',score($m,[0,0])));
                $act('score',score($m,[0,0],$m['a']));
            }
            if ($lanes===2 && $n!==10 && $s['tournament']['current_round']===$games/2+1) {
                $hf=slot($read(),'H1');
                $act('score',score($hf,[0,3]));
                check(in_array($hf['b'],$read()['group']['slots']['P1']['pair'],true),'Automatischer Teilnehmerwechsel');
                $act('score',score(slot($read(),'H1'),[0,0],$hf['a']));
            }
            if (!$read()['placements']) $act('next');
        }
        $act('finish');
        $s=$read();
        check(count($s['matches'])===$total && count($s['rounds'])===$g['totalRounds'],'Spielzahl');
        check(count(array_unique(array_column($s['placements'],'id')))===$n && array_column($s['placements'],'rank')===range(1,$n),'Platzierungen');
        $counts=$positions=$lanesUsed=[];
        foreach ($s['matches'] as $m) {
            check(!isset($lanesUsed[$m['round']][$m['lane']]),'Bahn doppelt');
            $lanesUsed[$m['round']][$m['lane']]=$m['slot'];
            foreach ([$m['a'],$m['b']] as $team) {
                check(!isset($positions[$team][$m['round']]),'Team doppelt');
                $positions[$team][$m['round']]=1;
                $counts[$team]=count($positions[$team]);
            }
            if (str_starts_with($m['slot'],'P')) check($s['placements'][(int)substr($m['slot'],1)-1]['id']===$m['a'],'Sieger Stechen');
        }
        if ($lanes===2) check(array_column(array_slice($s['matches'],$games),'slot')===array_keys($g['slots']),'Reihenfolge');
        check(min($counts)===($n===10?5:4) && max($counts)===5,'Einsätze');
        $act('visibility',['hidden'=>true]);
        $public=$service->snapshot($id)['data'];
        check(!isset($public['group']) && !$public['matches'] && !$public['placements'],'Sperre');
        $act('visibility',['hidden'=>false]);
        $final=slot($s,'P1');
        $act('score',score($final,[0,6]));
        check($read()['placements'][0]['id']===$final['b'],'Finalkorrektur');
        if ($n!==10) {
            $s=$read(); $hf=slot($s,'H1');
            $payload=score($hf,[0,3]);
            $warning=denied(fn()=>$act('score',$payload));
            check(count($warning->details['affected'])===2 && $read()===$s,'Rücknahme');
            $act('score',$payload+['confirmChanges'=>$warning->details['confirmation']]);
            check(slot($read(),'P5')===slot($s,'P5') && !$read()['placements'] && in_array($hf['b'],$read()['group']['slots']['P1']['pair'],true),'Abhängigkeiten');
        }
        if ($lanes===2) {
            $s=$read();
            $m=current(array_filter($s['matches'],fn($m)=>!$m['slot'] && !in_array($tables['A'][0]['id'],[$m['a'],$m['b']],true) && $m['label']==='Gruppe A'));
            $payload=score($m,[6,0]);
            for ($i=0;$i<4;$i++) {
                try { $act('score',$payload); break; }
                catch (AppError $error) {
                    if(isset($error->details['ties'])) $payload['orders']=orders($error->details['ties'])+($payload['orders']??[]);
                    elseif(isset($error->details['affected'])) $payload['confirmChanges']=$error->details['confirmation'];
                    else throw $error;
                }
            }
            check($read()['group']['tables']['A'][0]['id']===$m['a'] && isset($payload['confirmChanges']),'Gruppenkorrektur');
        }
        // Resume at the earliest invalidated game, retaining independent results.
        for ($step=0; $step<12 && !($s=$read())['placements']; $step++) {
            foreach ($s['matches'] as $m) if ($m['status']==='live') $act('score',score($m,[5,0]));
            if (!$read()['placements']) $act('next');
        }
        check(count($read()['placements'])===$n,'Wiederaufnahme bis zum Abschluss');
        if ($read()['tournament']['status']!=='completed') $act('finish');
        $act('delete',['confirmName'=>"Gruppe $n"]);
    }
}
$db->query('DELETE FROM esm_users WHERE id=?',[$user]);
echo "$checks Prüfungen für Gruppen und Endrunde bestanden.\n";
