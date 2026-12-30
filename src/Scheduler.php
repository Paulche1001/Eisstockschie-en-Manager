<?php
declare(strict_types=1);
namespace SSC;

final class Scheduler
{
    /** A round is a simultaneous matching; lanes are numbered from one. */
    public static function generate(array $teamIds, int $lanes): array
    {
        $n = count($teamIds);
        if ($n < 2 || $n > 64 || count(array_unique($teamIds)) !== $n || $lanes < 1 || $lanes > 32) {
            throw new AppError('Bitte 2 bis 64 unterschiedliche Teams und 1 bis 32 Bahnen angeben.');
        }
        $capacity = min($lanes, intdiv($n, 2));
        // Orient a complete graph of odd size; for even team counts the
        // missing dummy opponent leaves floor/ceil((n-1)/2) starts per team.
        $positions = array_flip(array_values($teamIds));
        $orientationSize = $n % 2 ? $n : $n + 1;
        $ring = array_values($teamIds);
        if ($n % 2) $ring[] = null;
        $size = count($ring);
        $rounds = [];
        for ($round = 0; $round < $size - 1; $round++) {
            $pairs = [];
            for ($i = 0; $i < intdiv($size, 2); $i++) {
                $a = $ring[$i]; $b = $ring[$size - 1 - $i];
                if ($a !== null && $b !== null) $pairs[] = [min($a, $b), max($a, $b)];
            }
            $rounds[] = $pairs;
            $last = array_pop($ring);
            array_splice($ring, 1, 0, [$last]);
        }
        $minimum = max($size - 1, (int) ceil(($n * ($n - 1) / 2) / $capacity));
        while (count($rounds) < $minimum) $rounds[] = [];

        // Recolour alternating paths between two matchings. This keeps every
        // team conflict-free while moving games to underfilled rounds.
        while (true) {
            $counts = array_map('count', $rounds);
            $donor = array_search(max($counts), $counts, true);
            if ($counts[$donor] <= $capacity) break;
            $recipient = array_search(min($counts), $counts, true);
            $adjacent = [];
            foreach ([$donor, $recipient] as $color) foreach ($rounds[$color] as $index => [$a, $b]) {
                $edge = ['color' => $color, 'index' => $index, 'a' => $a, 'b' => $b];
                $adjacent[$a][] = $edge; $adjacent[$b][] = $edge;
            }
            $seen = []; $moved = false;
            foreach (array_keys($adjacent) as $start) {
                if (isset($seen[$start])) continue;
                $queue = [$start]; $component = [];
                while ($queue) {
                    $vertex = array_pop($queue);
                    if (isset($seen[$vertex])) continue;
                    $seen[$vertex] = true;
                    foreach ($adjacent[$vertex] as $edge) {
                        $component[$edge['color'] . ':' . $edge['index']] = $edge;
                        $other = $edge['a'] === $vertex ? $edge['b'] : $edge['a'];
                        if (!isset($seen[$other])) $queue[] = $other;
                    }
                }
                $from = array_filter($component, static fn($edge) => $edge['color'] === $donor);
                if (count($from) * 2 <= count($component)) continue;
                $out = [$donor => [], $recipient => []];
                foreach ($component as $edge) {
                    unset($rounds[$edge['color']][$edge['index']]);
                    $out[$edge['color'] === $donor ? $recipient : $donor][] = [$edge['a'], $edge['b']];
                }
                foreach ([$donor, $recipient] as $color) $rounds[$color] = array_merge(array_values($rounds[$color]), $out[$color]);
                $moved = true; break;
            }
            if (!$moved) throw new \LogicException('Spielplan konnte nicht ausgeglichen werden.');
        }

        // Prefer teams that have waited longer and spread their lane usage.
        $wait = array_fill_keys($teamIds, 0); $usage = [];
        $ordered = [];
        while ($rounds) {
            $best = array_key_first($rounds); $bestScore = -1;
            foreach ($rounds as $index => $pairs) {
                $score = 0;
                foreach ($pairs as [$a, $b]) $score += ($wait[$a] + 1) ** 2 + ($wait[$b] + 1) ** 2;
                if ($score > $bestScore) { $best = $index; $bestScore = $score; }
            }
            $pairs = $rounds[$best]; unset($rounds[$best]);
            foreach ($wait as &$age) $age++;
            unset($age);
            $free = range(1, $lanes); $games = [];
            foreach ($pairs as [$a, $b]) {
                usort($free, static fn($x, $y) => (($usage[$a][$x] ?? 0) + ($usage[$b][$x] ?? 0)) <=> (($usage[$a][$y] ?? 0) + ($usage[$b][$y] ?? 0)) ?: $x <=> $y);
                $lane = array_shift($free);
                $distance = ($positions[$b] - $positions[$a] + $orientationSize) % $orientationSize;
                $first = $distance <= intdiv($orientationSize, 2) ? $a : $b;
                $games[] = ['a' => $a, 'b' => $b, 'lane' => $lane, 'first' => $first];
                $usage[$a][$lane] = ($usage[$a][$lane] ?? 0) + 1;
                $usage[$b][$lane] = ($usage[$b][$lane] ?? 0) + 1;
                $wait[$a] = $wait[$b] = 0;
            }
            $ordered[] = $games;
        }
        return $ordered;
    }
}
