<?php
declare(strict_types=1);
namespace SSC;

final class GroupService
{
    public function __construct(private readonly Database $db) {}

    public function store(int $id, array $state): void
    {
        $this->db->query('UPDATE esm_tournaments SET group_data = ? WHERE id = ?', [json_encode($state, JSON_THROW_ON_ERROR), $id]);
    }

    public static function describe(array &$data, array $state): void
    {
        $groups = [];
        foreach ($state['groups'] as $letter => $members) foreach ($members as $id) $groups[$id] = $letter;
        foreach ($data['matches'] as &$match) {
            $key = $match['slot'];
            $match['label'] = $key ? $state['slots'][$key]['label'] : 'Gruppe '.$groups[$match['a']];
        }
        unset($match);
        $info = GroupFormat::analyze($state, $data);
        $data['placements'] = $info['placements'];
        unset($info['placements']);
        $data['group'] = $info;
    }

    public function update(string $action, array $t, array $input, array $data, int $userId): void
    {
        if ($t['mode'] !== 'groups' || !$t['group_data']) throw new AppError('Kein Gruppenspielplan vorhanden.', 409);
        $id = (int) $t['id'];
        $state = json_decode($t['group_data'], true, 32, JSON_THROW_ON_ERROR);
        $info = $data['group'];
        if ($action === 'decide') {
            if ($state['started'] || !$info['ties']) throw new AppError('Es liegt kein offener Gleichstand vor.', 409);
            $this->resolve($state, $info['ties'], $input, $userId);
            $this->store($id, $state);
            return;
        }
        if ($action === 'finals') {
            if ($t['status'] !== 'running' || $state['started'] || !$info['ready']) throw new AppError('Die Endrunde ist bereits gestartet oder die Gruppenplätze stehen noch nicht fest.', 409);
            $state['started'] = true;
            for ($n = count($data['rounds']) + 1; $n <= $info['totalRounds']; $n++) {
                $this->db->query('INSERT INTO esm_rounds (tournament_id, number, stage, label) VALUES (?, ?, 1, ?)', [$id, $n, "Endrunde · Runde $n"]);
            }
        } elseif (!$state['started']) return;

        // New ties from corrections must be settled in the same transaction.
        while ($info['ties']) {
            $this->resolve($state, $info['ties'], $input, $userId);
            $info = GroupFormat::analyze($state, $data);
        }
        $this->sync($t, $state, $info, $data, $input, $userId);
        $this->store($id, $state);
    }

    private function resolve(array &$state, array $ties, array $input, int $userId): void
    {
        foreach ($ties as $tie) {
            $key = $tie['key'];
            $ids = $input['orders'][$key] ?? null;
            if (!is_array($ids) || !array_is_list($ids)) throw new AppError('Bitte zuerst die Reihenfolge bei Gleichstand festlegen.', 422, ['ties'=>$ties]);
            $sorted = $ids;
            sort($sorted);
            if ($sorted !== $tie['ids']) throw new AppError('Jedes punktgleiche Team muss genau einmal gewählt werden.', 422, ['ties'=>$ties]);
            $state['orders'][$key] = $ids;
            $state['decisions'][$key] = ['user'=>$userId, 'time'=>time()];
        }
    }

    private function sync(array $t, array &$state, array $info, array $data, array $input, int $userId): void
    {
        $id = (int) $t['id'];
        $matches = array_column($data['matches'], null, 'slot');
        $names = array_column($data['teams'], 'name', 'id');
        $current = (int) $t['current_round'];
        $resume = $current;
        $changes = $warnings = [];
        foreach ($info['slots'] as $key => $slot) {
            $m = $matches[$key] ?? null;
            if (!$m) continue;
            $state['slots'][$key]['lane'] = $m['lane'];
            if (!array_diff([$m['a'],$m['b']], $slot['pair'])) continue;
            $changes[] = $m;
            if ($m['status'] !== 'planned' || array_filter($m['ends'], [Rules::class, 'validEnd'])) {
                $points = implode(' : ', Rules::totals($m['ends']));
                $extra = $m['shootout'] ? ' · Stechen für '.$names[$m['shootout']] : '';
                $warnings[] = $slot['label'].' · '.$names[$m['a']].' – '.$names[$m['b']]." ($points$extra)";
            }
            $resume = min($resume, $m['round']);
        }
        if ($warnings) {
            $token = hash('sha256', json_encode([$id,$t['version'],$warnings,$info['slots']], JSON_THROW_ON_ERROR));
            if (($input['confirmChanges'] ?? null) !== $token) {
                throw new AppError('Diese Spiele müssen zurückgesetzt werden. Die bisherigen Ergebnisse gehen verloren.', 422,
                    ['affected'=>$warnings, 'confirmation'=>$token]);
            }
        }
        $balance = array_fill_keys(array_keys($names), 0);
        foreach ($changes as $m) {
            $state['resets'][] = ['user'=>$userId, 'time'=>time(), 'match'=>$m];
            $this->db->query('DELETE FROM esm_matches WHERE id = ?', [$m['id']]);
            unset($matches[$m['slot']]);
        }
        foreach ($data['matches'] as $m) {
            if ($m['slot'] && !isset($matches[$m['slot']])) continue;
            $balance[$m['a']]++;
            $balance[$m['b']]--;
        }
        foreach ($state['slots'] as $key => $slot) {
            [$a,$b] = $info['slots'][$key]['pair'];
            if (!$a || !$b || isset($matches[$key])) continue;
            $first = $balance[$a] <= $balance[$b] ? $a : $b;
            $this->db->query("INSERT INTO esm_matches (tournament_id,round_id,lane_id,team_a,team_b,starts_with_b,final_slot)
                SELECT r.tournament_id,r.id,l.id,?,?,?,? FROM esm_rounds r JOIN esm_lanes l ON l.tournament_id=r.tournament_id
                WHERE r.tournament_id=? AND r.number=? AND l.number=?",
                [min($a,$b),max($a,$b),(int)($first===max($a,$b)),$key,$id,$slot['round'],$slot['lane']]);
            $balance[$a] += $first === $a ? 1 : -1;
            $balance[$b] += $first === $b ? 1 : -1;
        }
        if (!$changes || !$warnings) return;
        // Park later games with their existing scores. Completed games stay completed.
        $this->db->query("UPDATE esm_matches m JOIN esm_rounds r ON m.round_id=r.id
            SET m.status=IF(r.number=?,'live','planned'),m.version=m.version+1
            WHERE m.tournament_id=? AND r.number>=? AND m.status<>'completed'", [$resume,$id,$resume]);
        $this->db->query("UPDATE esm_rounds SET status=IF(number=?,'running','planned') WHERE tournament_id=? AND number>=?", [$resume,$id,$resume]);
        $this->db->query("UPDATE esm_tournaments SET current_round=?, status='running' WHERE id=?", [$resume,$id]);
    }
}
