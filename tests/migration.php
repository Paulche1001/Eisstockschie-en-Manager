<?php
declare(strict_types=1);
require dirname(__DIR__) . '/src/bootstrap.php';
use SSC\Database;
use SSC\Schema;
use SSC\TournamentService;
$root=dirname(__DIR__);$config=require $root.'/.qa/test-config.php';
if($config['database']['host']!=='127.0.0.1'||!str_starts_with($config['database']['name'],'esm_test_'))exit(1);
$admin=new PDO('mysql:host=127.0.0.1;port=33079;charset=utf8mb4','root','',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
foreach([1,2,3,4,5]as$sourceVersion){
$name='esm_test_migrate_'.bin2hex(random_bytes(4));
$admin->exec("CREATE DATABASE `{$name}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
$admin->exec('GRANT ALL ON `'.$name.'`.* TO '.$admin->quote($config['database']['user'])."@'127.0.0.1'");
$config['database']['name']=$name;$db=new Database($config);
$source=file_get_contents(__DIR__.'/fixtures/schema-v1.sql');
if($sourceVersion>=2)$source.="\n".file_get_contents($root.'/database/migrations/002_modes_visibility_bracket.sql');
if($sourceVersion>=3)$source.="\n".file_get_contents($root.'/database/migrations/003_configurable_ends.sql');
if($sourceVersion>=4)$source.="\n".file_get_contents($root.'/database/migrations/004_starting_order.sql');
if($sourceVersion>=5)$source.="\n".file_get_contents($root.'/database/migrations/005_match_colors.sql');
foreach(explode(';',preg_replace('/^--.*$/m','',$source))as$sql)if(trim($sql)!=='')$db->pdo->exec($sql);
$db->query("INSERT INTO esm_tournaments (name,event_date,lane_count,status,current_round) VALUES ('Bestandscup','2026-11-19',1,'completed',1)");
$db->query("INSERT INTO esm_teams (tournament_id,name) VALUES (1,'Team A'),(1,'Team B')");
$db->query('INSERT INTO esm_lanes (tournament_id,number) VALUES (1,1)');
$db->query("INSERT INTO esm_rounds (tournament_id,number,status) VALUES (1,1,'completed')");
$db->query("INSERT INTO esm_matches (tournament_id,round_id,lane_id,team_a,team_b,status) VALUES (1,1,1,1,2,'completed')");
$db->query('INSERT INTO esm_match_ends (match_id,number,score_a,score_b) VALUES (1,1,6,0),(1,2,0,3),(1,3,0,3)');
$before=$db->all('SELECT * FROM esm_match_ends');
if($sourceVersion>=2){
    $db->query("UPDATE esm_tournaments SET mode='knockout' WHERE id=1");
    $db->query('INSERT INTO esm_decision_ends (match_id,number,score_a,score_b) VALUES (1,4,3,0)');
    $db->query("INSERT INTO esm_bracket_nodes (tournament_id,stage,position,slot_order,team_a,team_b,winner,loser,status,match_id) VALUES (1,1,1,1,1,2,1,2,'completed',1)");
}
Schema::backup($db,$root.'/.qa/migration-backup.sql');Schema::upgrade($db);Schema::upgrade($db);
$s=(new TournamentService($db))->snapshot(1)['data'];
if($db->all('SELECT * FROM esm_match_ends')!==$before||$s['tournament']['ends_per_match']!==3||$s['tournament']['scores_hidden'])throw new RuntimeException('Bestandsdaten beim Update verändert.');
if($sourceVersion===1&&($s['tournament']['mode']!=='round_robin'||$s['standings'][0]['rank']!==1||$s['standings'][1]['rank']!==1))throw new RuntimeException('Alte Tabellenwertung verändert.');
if($sourceVersion>=2&&($s['tournament']['mode']!=='knockout'||count($s['matches'][0]['ends'])!==4||$s['placements'][0]['id']!==1))throw new RuntimeException('Alter K.-o.-Cup oder Entscheidungsdurchgang verändert.');
if((int)$db->one('SELECT schema_version FROM esm_meta WHERE id=1')['schema_version']!==6||$s['matches'][0]['a']!==1||$s['matches'][0]['b']!==2||$s['matches'][0]['colors']!==[null,null])throw new RuntimeException('Teamreihenfolge oder Farben im Bestand veraendert.');
// A partially applied ADD COLUMN must be safe to resume through the CLI.
$db->query('UPDATE esm_meta SET schema_version=4 WHERE id=1');Schema::upgrade($db);
if(!str_contains(file_get_contents($root.'/.qa/migration-backup.sql'),'Bestandscup'))throw new RuntimeException('Sicherung fehlt.');
}
echo 'Schema-Updates 1/2/3/4/5 → 6 bestanden: bestehende Reihenfolge, Punkte und K.-o.-Entscheidungen erhalten; Farben neutral; erneuter und unterbrochener Aufruf sicher.',PHP_EOL;
