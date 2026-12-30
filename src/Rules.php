<?php
declare(strict_types=1);
namespace SSC;

final class Rules
{
    public static function validEnd(mixed $end): bool
    {
        return is_array($end) && array_is_list($end) && count($end) === 2 &&
            is_int($end[0]) && is_int($end[1]) &&
            in_array($end[0], [0, 3, 5, 6], true) && in_array($end[1], [0, 3, 5, 6], true) &&
            ($end[0] === 0 || $end[1] === 0);
    }

    public static function validateEnds(mixed $ends, bool $finished, bool $knockout = false, int $regularEnds = 3): array
    {
        if ($regularEnds < 1 || $regularEnds > 30) throw new AppError('Bitte 1 bis 30 reguläre Durchgänge wählen.');
        if (!is_array($ends) || !array_is_list($ends) || count($ends) < $regularEnds || count($ends) > ($knockout ? 255 : $regularEnds)) {
            throw new AppError("Eine Begegnung hat {$regularEnds} reguläre Wertungsdurchgänge.");
        }
        foreach ($ends as $end) {
            if (!$finished && $end === [null, null]) continue;
            if (!self::validEnd($end)) throw new AppError('Bitte gültige Ergebnisse für alle benötigten Durchgänge auswählen. Erlaubt sind 0:0, 3:0, 5:0, 6:0 und die umgekehrten Ergebnisse.');
        }
        if ($knockout) {
            $base = array_slice($ends, 0, $regularEnds);
            if (count($ends) > $regularEnds) {
                if (count(array_filter($base, [self::class, 'validEnd'])) !== $regularEnds || self::totals($base)[0] !== self::totals($base)[1]) throw new AppError('Entscheidungsdurchgänge sind erst nach allen regulären Durchgängen bei Gleichstand erlaubt.');
                for ($i = $regularEnds; $i < count($ends); $i++) {
                    if (self::winner(array_slice($ends, 0, $i), $regularEnds) !== null || ($i > $regularEnds && !self::validEnd($ends[$i - 1]))) throw new AppError('Nach einem entscheidenden Durchgang sind keine weiteren Durchgänge erlaubt.');
                }
            }
            if ($finished && self::winner($ends, $regularEnds) === null) throw new AppError('Ein K.-o.-Spiel braucht einen Sieger. Bitte einen weiteren Entscheidungsdurchgang erfassen.');
        }
        return $ends;
    }

    public static function winner(array $ends, int $regularEnds = 3): ?int
    {
        $score = self::totals(array_slice($ends, 0, $regularEnds));
        if ($score[0] !== $score[1]) return $score[0] > $score[1] ? 0 : 1;
        foreach (array_slice($ends, $regularEnds) as $end) if (self::validEnd($end) && $end[0] !== $end[1]) return $end[0] > $end[1] ? 0 : 1;
        return null;
    }

    public static function totals(array $ends): array
    {
        $score = [0, 0];
        foreach ($ends as $end) if (self::validEnd($end)) { $score[0] += $end[0]; $score[1] += $end[1]; }
        return $score;
    }

    public static function standings(array $teams, array $matches, int $regularEnds = 3): array
    {
        $rows = [];
        foreach ($teams as $team) $rows[$team['id']] = $team + ['played' => 0, 'wins' => 0, 'points' => 0];
        foreach ($matches as $match) {
            if ($match['status'] !== 'completed') continue;
            self::validateEnds($match['ends'], true, false, $regularEnds);
            $score = self::totals($match['ends']);
            foreach (['a', 'b'] as $side => $key) {
                $id = $match[$key];
                $rows[$id]['played']++;
                $rows[$id]['points'] += $score[$side];
                if ($score[$side] > $score[1 - $side]) $rows[$id]['wins']++;
            }
        }
        $rows = array_values($rows);
        usort($rows, static fn(array $a, array $b): int => $b['wins'] <=> $a['wins'] ?: $b['points'] <=> $a['points'] ?: strnatcasecmp($a['name'], $b['name']) ?: $a['id'] <=> $b['id']);
        foreach ($rows as $index => &$row) {
            $previous = $rows[$index - 1] ?? null;
            $row['rank'] = $previous && $previous['wins'] === $row['wins'] && $previous['points'] === $row['points'] ? $previous['rank'] : $index + 1;
        }
        unset($row);
        return $rows;
    }
}
