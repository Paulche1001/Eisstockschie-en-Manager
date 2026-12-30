<?php
declare(strict_types=1);
namespace SSC;

final class GroupFormat
{
    public static function checkSize(int $n): void
    {
        if (!in_array($n, [8, 10, 12], true)) throw new AppError('Die Gruppenphase mit Endrunde ist nur mit 8, 10 oder 12 Teams möglich.');
    }

    public static function draw(array $ids, int $lanes): array
    {
        $n = count($ids);
        self::checkSize($n);
        shuffle($ids);
        $groups = $days = [];
        foreach (array_chunk($ids, $n === 10 ? 5 : 4) as $i => $members) {
            $groups[chr(65 + $i)] = $members;
            foreach (Scheduler::generate($members, 2) as $day => $games) {
                foreach ($games as $game) $days[$day][] = $game;
            }
        }
        // Two consecutive games per group are disjoint. A shorter window
        // than a full day cannot span two days of the same group.
        $rounds = array_chunk(array_merge(...$days), min($lanes, 2 * count($groups)));
        $slots = self::slots($n, $lanes, count($rounds));
        $state = ['groups' => $groups, 'slots' => $slots, 'started' => false, 'orders' => []];
        return [$state, $rounds];
    }

    private static function slots(int $n, int $lanes, int $offset): array
    {
        $pairs = match ($n) {
            8 => ['H1'=>['A1','B2'], 'H2'=>['A2','B1']],
            12 => ['H1'=>['R1','R4'], 'H2'=>['R2','R3']],
            default => [],
        };
        for ($p = $n - 1; $p >= 1; $p -= 2) {
            $rank = intdiv($p + 1, 2);
            $pairs["P$p"] = match (true) {
                $n !== 10 && $p === 1 => ['W1','W2'],
                $n !== 10 && $p === 3 => ['L1','L2'],
                $n === 12 => ["R$p", 'R'.($p + 1)],
                default => ["A$rank","B$rank"],
            };
        }
        $slots = [];
        foreach ($pairs as $key => $sources) {
            $i = count($slots);
            $round = $offset + 1 + intdiv($i, $lanes);
            // Both downstream games must follow both semifinals.
            if ($n !== 10 && in_array($key, ['P3','P1'], true)) $round = max($round, $offset + 2);
            $lane = 1 + count(array_filter($slots, fn($s) => $s['round'] === $round));
            $place = (int) substr($key, 1);
            $label = $key[0] === 'H' ? "Halbfinale $place" : ($place === 1 ? 'Finale' : "Spiel um Platz $place");
            $slots[$key] = compact('key', 'sources', 'round', 'lane', 'label');
        }
        return $slots;
    }

    // Only an explicit permutation of the exact tied block may break a tie.
    private static function rank(array $rows, string $scope, array $orders, array &$ties, bool $complete): array
    {
        $blocks = $result = [];
        foreach ($rows as $row) {
            $key = $scope.'-'.($row['groupRank'] ?? 0).'-'.$row['wins'].'-'.$row['points'];
            $blocks[$key][] = $row;
        }
        foreach ($blocks as $key => $block) {
            $rank = count($result) + 1;
            $ids = array_column($block, 'id');
            sort($ids);
            $key .= '-'.implode('-', $ids);
            $order = $orders[$key] ?? [];
            $sorted = $order;
            sort($sorted);
            $manual = count($ids) > 1 && $sorted === $ids;
            $tied = count($ids) > 1 && !$manual;
            if ($manual) {
                $byId = array_column($block, null, 'id');
                $block = array_map(fn($id) => $byId[$id], $order);
            } elseif ($tied && $complete) {
                $ties[] = compact('scope', 'key', 'rank', 'ids');
            }
            foreach ($block as $row) {
                $row['rank'] = $tied ? $rank : count($result) + 1;
                $row['tied'] = $tied;
                $row['manual'] = $manual;
                $result[] = $row;
            }
        }
        return $result;
    }

    public static function analyze(array $state, array $data): array
    {
        $teams = array_column($data['teams'], null, 'id');
        $games = array_filter($data['matches'], fn($m) => !$m['slot']);
        $complete = !array_filter($games, fn($m) => $m['status'] !== 'completed');
        $tables = $ties = $ranking = $seeds = [];
        foreach ($state['groups'] as $group => $ids) {
            $rows = Rules::standings(array_intersect_key($teams, array_flip($ids)),
                array_filter($games, fn($m) => in_array($m['a'], $ids, true)), $data['tournament']['ends_per_match']);
            $tables[$group] = self::rank($rows, $group, $state['orders'], $ties, $complete);
        }
        if ($complete && !$ties) {
            foreach ($tables as $group => $rows) foreach ($rows as $row) {
                $seeds[$group.$row['rank']] = $row['id'];
                if (count($teams) === 12) $ranking[] = $row + ['group'=>$group, 'groupRank'=>$row['rank']];
            }
            if ($ranking) {
                usort($ranking, fn($a,$b) => $a['groupRank'] <=> $b['groupRank'] ?: $b['wins'] <=> $a['wins'] ?: $b['points'] <=> $a['points']);
                $ranking = self::rank($ranking, 'R', $state['orders'], $ties, true);
                if (!$ties) foreach ($ranking as $row) $seeds['R'.$row['rank']] = $row['id'];
            }
        }
        $ready = $complete && !$ties;
        $matches = array_column($data['matches'], null, 'slot');
        $slots = $places = [];
        foreach ($state['slots'] as $key => $slot) {
            $pair = array_map(fn($source) => $seeds[$source] ?? null, $slot['sources']);
            $m = $matches[$key] ?? null;
            $winner = null;
            // A correction can invalidate a semifinal. Never propagate its old winner.
            if ($m && !array_diff([$m['a'], $m['b']], $pair)) {
                $slot['lane'] = $m['lane'];
                if ($m['status'] === 'completed') {
                    $winner = $m['shootout'] ?? (Rules::winner($m['ends'], $data['tournament']['ends_per_match']) === 0 ? $m['a'] : $m['b']);
                    $loser = $winner === $m['a'] ? $m['b'] : $m['a'];
                    $p = (int) substr($key, 1);
                    if ($key[0] === 'H') {
                        $seeds["W$p"] = $winner;
                        $seeds["L$p"] = $loser;
                    } else {
                        $places[$p] = $teams[$winner] + ['rank'=>$p];
                        $places[$p+1] = $teams[$loser] + ['rank'=>$p+1];
                    }
                }
            }
            $slots[$key] = $slot + compact('pair','winner');
        }
        ksort($places);
        $placements = count($places) === count($teams) ? array_values($places) : [];
        $started = $state['started'];
        $totalRounds = $slots['P1']['round'];
        return compact('tables','ranking','ties','slots','ready','complete','started','placements','totalRounds');
    }
}
