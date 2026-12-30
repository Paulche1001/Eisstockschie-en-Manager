<?php
declare(strict_types=1);
namespace SSC;

final class BracketService
{
    public function __construct(private readonly Database $db) {}

    private static function shuffle(array $items): array
    {
        for ($i = count($items) - 1; $i > 0; $i--) { $j = random_int(0, $i); [$items[$i], $items[$j]] = [$items[$j], $items[$i]]; }
        return $items;
    }

    public function generate(int $id, array $teamIds, int $lanes): void
    {
        $n = count($teamIds); $size = 2; $stages = 1;
        while ($size < $n) { $size *= 2; $stages++; }
        $teams = self::shuffle($teamIds);
        $byes = self::shuffle(array_merge(array_fill(0, $size - $n, true), array_fill(0, $n - intdiv($size, 2), false)));
        $order = 0; $number = 0;
        for ($stage = 1; $stage <= $stages; $stage++) {
            $nodes = intdiv($size, 2 ** $stage);
            for ($position = 1; $position <= $nodes; $position++) {
                $a = $stage === 1 ? array_pop($teams) : null;
                $bye = $stage === 1 && $byes[$position - 1];
                $b = $stage === 1 && !$bye ? array_pop($teams) : null;
                $slot = $stage === 1 ? ($bye ? 0 : ++$order) : $position;
                if ($stage === $stages && $n >= 4) $slot = 2;
                $this->db->query('INSERT INTO esm_bracket_nodes (tournament_id, stage, position, team_a, team_b, winner, status, slot_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [$id, $stage, $position, $a, $b, $bye ? $a : null, $bye ? 'bye' : 'pending', $slot]);
            }
            if ($stage === $stages && $n >= 3) $this->db->query("INSERT INTO esm_bracket_nodes (tournament_id, stage, position, kind, slot_order) VALUES (?, ?, 1, 'bronze', ?)", [$id, $stage, $n >= 4 ? 1 : 0]);
            $games = $stage === 1 ? $order : $nodes + ($stage === $stages && $n >= 4 ? 1 : 0);
            $slots = (int) ceil($games / $lanes);
            $title = self::stageLabel($stage, $stages);
            for ($part = 1; $part <= $slots; $part++) {
                $label = $title . ($slots > 1 ? " · Spielrunde {$part}/{$slots}" : '');
                if ($stage === $stages && $n >= 4) $label = $lanes === 1 ? ($part === 1 ? 'Spiel um Platz 3' : 'Finale') : 'Finale & Spiel um Platz 3';
                $this->db->query('INSERT INTO esm_rounds (tournament_id, number, stage, label) VALUES (?, ?, ?, ?)', [$id, ++$number, $stage, $label]);
            }
        }
        $this->refresh($id);
    }

    public static function stageLabel(int $stage, int $total): string
    {
        return match ($total - $stage) { 0 => 'Finale', 1 => 'Halbfinale', 2 => 'Viertelfinale', 3 => 'Achtelfinale', default => 'K.-o.-Runde ' . $stage };
    }

    public function nodes(int $id): array
    {
        $nodes = $this->db->all('SELECT * FROM esm_bracket_nodes WHERE tournament_id = ? ORDER BY stage, kind, position', [$id]);
        foreach ($nodes as &$node) foreach (['id','tournament_id','stage','position','slot_order','team_a','team_b','winner','loser','match_id'] as $field) $node[$field] = $node[$field] === null ? null : (int) $node[$field];
        unset($node);
        return $nodes;
    }

    public function winner(int $id, int $matchId, array $ends, int $regularEnds = 3): void
    {
        $node = $this->db->one('SELECT * FROM esm_bracket_nodes WHERE match_id = ? AND tournament_id = ?', [$matchId, $id]);
        if (!$node) throw new \LogicException('K.-o.-Begegnung ohne Turnierbaum.');
        $match = $this->db->one('SELECT team_a, team_b FROM esm_matches WHERE id = ?', [$matchId]);
        $side = Rules::winner($ends, $regularEnds);
        if ($side === null) throw new AppError('Ein K.-o.-Spiel braucht einen Sieger. Bitte einen Entscheidungsdurchgang erfassen.');
        $winner = (int) $match[$side === 0 ? 'team_a' : 'team_b'];
        $loser = (int) $match[$side === 0 ? 'team_b' : 'team_a'];
        if ($node['winner'] !== null && (int) $node['winner'] !== $winner) {
            $started = $this->db->one("SELECT m.id FROM esm_matches m JOIN esm_rounds r ON r.id = m.round_id WHERE m.tournament_id = ? AND r.stage > ? AND m.status <> 'planned' LIMIT 1", [$id, $node['stage']]);
            if ($started) throw new AppError('Der Sieger kann nicht mehr geändert werden: Die nächste K.-o.-Stufe hat bereits begonnen. Punktkorrekturen mit unverändertem Sieger sind möglich.', 409);
            $this->db->query('DELETE m FROM esm_matches m JOIN esm_rounds r ON r.id = m.round_id WHERE m.tournament_id = ? AND r.stage > ?', [$id, $node['stage']]);
            $this->db->query("UPDATE esm_bracket_nodes SET team_a = NULL, team_b = NULL, winner = NULL, loser = NULL, status = 'pending' WHERE tournament_id = ? AND stage > ?", [$id, $node['stage']]);
        }
        $this->db->query("UPDATE esm_bracket_nodes SET winner = ?, loser = ?, status = 'completed' WHERE id = ?", [$winner, $loser, $node['id']]);
    }

    public function refresh(int $id): void
    {
        $tournament = $this->db->one('SELECT lane_count FROM esm_tournaments WHERE id = ?', [$id]);
        $lanes = [];
        foreach ($this->db->all('SELECT id, number FROM esm_lanes WHERE tournament_id = ?', [$id]) as $lane) $lanes[(int) $lane['number']] = (int) $lane['id'];
        $nodes = $this->nodes($id);
        $total = max(array_column($nodes, 'stage'));
        $balance = [];
        foreach ($this->db->all('SELECT team_a, team_b, starts_with_b FROM esm_matches WHERE tournament_id = ?', [$id]) as $match) {
            $first = $match[$match['starts_with_b'] ? 'team_b' : 'team_a'];
            $second = $match[$match['starts_with_b'] ? 'team_a' : 'team_b'];
            $balance[$first] = ($balance[$first] ?? 0) + 1;
            $balance[$second] = ($balance[$second] ?? 0) - 1;
        }
        for ($stage = 1; $stage <= $total; $stage++) {
            $previous = []; $parentsReady = true;
            if ($stage > 1) {
                foreach ($this->nodes($id) as $node) if ($node['stage'] === $stage - 1 && $node['kind'] === 'main') {
                    $previous[$node['position']] = $node;
                    if ($node['status'] === 'pending') $parentsReady = false;
                }
            }
            foreach ($this->nodes($id) as $node) {
                if ($node['stage'] !== $stage) continue;
                if ($stage > 1) {
                    $a = $previous[$node['kind'] === 'bronze' ? 1 : 2 * $node['position'] - 1] ?? null;
                    $b = $previous[$node['kind'] === 'bronze' ? 2 : 2 * $node['position']] ?? null;
                    $field = $node['kind'] === 'bronze' ? 'loser' : 'winner';
                    $node['team_a'] = $a[$field] ?? null; $node['team_b'] = $b[$field] ?? null;
                    $this->db->query('UPDATE esm_bracket_nodes SET team_a = ?, team_b = ? WHERE id = ?', [$node['team_a'], $node['team_b'], $node['id']]);
                    if ($parentsReady && $node['slot_order'] === 0 && $node['kind'] === 'bronze') $this->db->query("UPDATE esm_bracket_nodes SET winner = ?, status = 'bye' WHERE id = ?", [$node['team_a'] ?? $node['team_b'], $node['id']]);
                }
                if (!$parentsReady || $node['match_id'] || !$node['slot_order'] || !$node['team_a'] || !$node['team_b']) continue;
                $rounds = $this->db->all('SELECT id FROM esm_rounds WHERE tournament_id = ? AND stage = ? ORDER BY number', [$id, $stage]);
                $roundIndex = intdiv($node['slot_order'] - 1, (int) $tournament['lane_count']);
                $lane = ($node['slot_order'] - 1) % (int) $tournament['lane_count'] + 1;
                $a = min($node['team_a'], $node['team_b']); $b = max($node['team_a'], $node['team_b']);
                $difference = ($balance[$a] ?? 0) <=> ($balance[$b] ?? 0);
                $startsWithB = $difference > 0 || ($difference === 0 && random_int(0, 1) === 1);
                $this->db->query('INSERT INTO esm_matches (tournament_id, round_id, lane_id, team_a, team_b, starts_with_b) VALUES (?, ?, ?, ?, ?, ?)', [$id, $rounds[$roundIndex]['id'], $lanes[$lane], $a, $b, $startsWithB ? 1 : 0]);
                $first = $startsWithB ? $b : $a; $second = $startsWithB ? $a : $b;
                $balance[$first] = ($balance[$first] ?? 0) + 1;
                $balance[$second] = ($balance[$second] ?? 0) - 1;
                $this->db->query('UPDATE esm_bracket_nodes SET match_id = ? WHERE id = ?', [(int) $this->db->pdo->lastInsertId(), $node['id']]);
            }
        }
    }

    public static function placements(array $nodes, array $teams): array
    {
        if (!$nodes) return [];
        $total = max(array_column($nodes, 'stage')); $rows = [];
        foreach ($nodes as $node) {
            if ($node['stage'] !== $total) continue;
            foreach (['winner' => $node['kind'] === 'bronze' ? 3 : 1, 'loser' => $node['kind'] === 'bronze' ? 4 : 2] as $key => $rank) {
                if (!$node[$key]) continue;
                foreach ($teams as $team) if ($team['id'] === $node[$key]) $rows[] = $team + ['rank' => $rank];
            }
        }
        usort($rows, static fn($a, $b) => $a['rank'] <=> $b['rank']);
        return $rows;
    }
}
