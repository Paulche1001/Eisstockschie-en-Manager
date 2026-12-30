<?php
declare(strict_types=1);
namespace SSC;

final class TournamentService
{
    public function __construct(private readonly Database $db) {}

    public function snapshot(?int $id, string $ifNoneMatch = '', bool $admin = false): array
    {
        return $this->db->transaction(fn() => $this->readState($id, $ifNoneMatch, $admin));
    }

    private function readState(?int $id, string $ifNoneMatch, bool $admin): array
    {
        $meta = $this->db->one('SELECT schema_version, revision FROM esm_meta WHERE id = 1');
        if (!$meta || (int) $meta['schema_version'] !== Schema::VERSION) throw new AppError('Ein Datenbankupdate ist erforderlich. Bitte die Updateanleitung verwenden.', 503);
        $catalog = $this->db->all("SELECT t.id, t.name, t.event_date, t.status, t.mode, t.scores_hidden, (SELECT COUNT(*) FROM esm_teams e WHERE e.tournament_id = t.id) AS team_count FROM esm_tournaments t ORDER BY CASE t.status WHEN 'running' THEN 0 WHEN 'paused' THEN 1 WHEN 'draft' THEN 2 ELSE 3 END, t.event_date DESC, t.id DESC");
        foreach ($catalog as &$entry) { $entry['id'] = (int) $entry['id']; $entry['team_count'] = (int) $entry['team_count']; $entry['scores_hidden'] = (bool) $entry['scores_hidden']; }
        unset($entry);
        $active = array_values(array_filter($catalog, static fn($entry) => $entry['status'] !== 'completed'));
        $archives = array_values(array_filter($catalog, static fn($entry) => $entry['status'] === 'completed'));
        $selected = $id ?? ($active[0]['id'] ?? null);
        $tournament = $selected ? $this->db->one('SELECT id, name, event_date, lane_count, status, current_round, version, mode, scores_hidden, ends_per_match, group_data FROM esm_tournaments WHERE id = ?', [$selected]) : null;
        if ($selected && !$tournament) throw new AppError('Dieses Turnier wurde nicht gefunden.', 404);
        $etag = '"esm-' . Schema::VERSION . '-' . ($admin ? 'admin' : 'public') . '-' . $meta['revision'] . '-' . ($selected ?? 0) . '"';
        if ($etag === $ifNoneMatch) return ['etag' => $etag, 'notModified' => true];
        $data = ['tournaments' => $active, 'archives' => $archives, 'adminView' => $admin, 'tournament' => null, 'teams' => [], 'matches' => [], 'rounds' => [], 'standings' => [], 'bracket' => [], 'placements' => []];
        if (!$tournament) return ['etag' => $etag, 'data' => $data];
        foreach (['id', 'lane_count', 'current_round', 'version', 'ends_per_match'] as $field) $tournament[$field] = (int) $tournament[$field];
        $tournament['scores_hidden'] = (bool) $tournament['scores_hidden'];
        $state = $tournament['group_data'];
        unset($tournament['group_data']);
        $data['tournament'] = $tournament;
        $data['teams'] = $this->db->all('SELECT id, name FROM esm_teams WHERE tournament_id = ? ORDER BY id', [$selected]);
        foreach ($data['teams'] as &$team) $team['id'] = (int) $team['id'];
        unset($team);
        $data['rounds'] = $this->db->all('SELECT id, number, status, stage, label FROM esm_rounds WHERE tournament_id = ? ORDER BY number', [$selected]);
        foreach ($data['rounds'] as &$round) { $round['id'] = (int) $round['id']; $round['number'] = (int) $round['number']; $round['stage'] = (int) $round['stage']; }
        unset($round);
        $raw = $this->db->all('SELECT m.id, m.final_slot, m.shootout, m.team_a, m.team_b, m.starts_with_b, m.color_a, m.color_b, m.status, m.version, r.number AS round_number, l.number AS lane_number FROM esm_matches m JOIN esm_rounds r ON r.id = m.round_id JOIN esm_lanes l ON l.id = m.lane_id WHERE m.tournament_id = ? ORDER BY r.number, l.number', [$selected]);
        $ends = $this->db->all('SELECT e.* FROM esm_match_ends e JOIN esm_matches m ON m.id = e.match_id WHERE m.tournament_id = ? UNION ALL SELECT e.* FROM esm_decision_ends e JOIN esm_matches m ON m.id = e.match_id WHERE m.tournament_id = ?', [$selected, $selected]);
        $byMatch = [];
        foreach ($ends as $end) $byMatch[$end['match_id']][(int) $end['number'] - 1] = [(int) $end['score_a'], (int) $end['score_b']];
        foreach ($raw as $match) {
            $values = $byMatch[$match['id']] ?? [];
            $matchEnds = [];
            $lastEnd = $values ? max($tournament['ends_per_match'] - 1, max(array_keys($values))) : $tournament['ends_per_match'] - 1;
            $reverse = (bool) $match['starts_with_b'];
            for ($i = 0; $i <= $lastEnd; $i++) {
                $end = $values[$i] ?? [null, null];
                $matchEnds[] = $reverse ? array_reverse($end) : $end;
            }
            $nextEnd = 0;
            while ($nextEnd < count($matchEnds) && Rules::validEnd($matchEnds[$nextEnd])) $nextEnd++;
            $needsDecision = $tournament['mode'] === 'knockout' && Rules::winner($matchEnds, $tournament['ends_per_match']) === null;
            $hasNextEnd = $match['status'] !== 'completed' && ($nextEnd < count($matchEnds) || $needsDecision);
            $first = (int) $match[$reverse ? 'team_b' : 'team_a'];
            $second = (int) $match[$reverse ? 'team_a' : 'team_b'];
            $data['matches'][] = [
                'id' => (int) $match['id'], 'a' => (int) $match[$reverse ? 'team_b' : 'team_a'], 'b' => (int) $match[$reverse ? 'team_a' : 'team_b'],
                'round' => (int) $match['round_number'], 'lane' => (int) $match['lane_number'],
                'status' => $match['status'], 'version' => (int) $match['version'],
                'ends' => $matchEnds, 'slot' => $match['final_slot'], 'shootout' => $match['shootout'],
                'colors' => [$match[$reverse ? 'color_b' : 'color_a'], $match[$reverse ? 'color_a' : 'color_b']],
                'startingTeam' => $hasNextEnd ? ($nextEnd % 2 === 0 ? $first : $second) : null,
            ];
        }
        if ($tournament['mode'] === 'knockout') {
            $data['bracket'] = (new BracketService($this->db))->nodes($selected);
            $data['placements'] = BracketService::placements($data['bracket'], $data['teams']);
        } elseif ($tournament['mode'] === 'groups') {
            if ($state) GroupService::describe($data, json_decode($state, true, 32, JSON_THROW_ON_ERROR));
        } else $data['standings'] = Rules::standings($data['teams'], $data['matches'], $tournament['ends_per_match']);
        if ($tournament['scores_hidden'] && !$admin) {
            unset($data['group']);
            $data['standings'] = []; $data['bracket'] = []; $data['placements'] = [];
            $data['matches'] = array_values(array_filter($data['matches'], static fn($match) => $tournament['status'] !== 'completed' && ($match['status'] === 'live' || ($match['status'] === 'planned' && $match['round'] === $tournament['current_round'] + 1))));
            foreach ($data['matches'] as &$match) { $match['ends'] = null; unset($match['version'], $match['shootout']); }
            unset($match);
        }
        return ['etag' => $etag, 'data' => $data];
    }

    public function mutate(string $action, array $input, int $userId): array
    {
        return $this->db->transaction(function () use ($action, $input, $userId): array {
            // One short application lock protects cross-table schedule invariants.
            // A match also has its own version so unrelated score entries can coexist.
            $this->db->one('SELECT id FROM esm_meta WHERE id = 1 FOR UPDATE');
            $matchVersion = null;
            if ($action === 'create') {
                $fields = $this->configuration($input);
                $this->db->query('INSERT INTO esm_tournaments (name, event_date, lane_count, created_by, mode, ends_per_match) VALUES (?, ?, ?, ?, ?, ?)', [$fields['name'], $fields['date'], $fields['lanes'], $userId, $fields['mode'], $fields['endsPerMatch']]);
                $id = (int) $this->db->pdo->lastInsertId();
                $this->insertTeamsAndLanes($id, $fields);
            } else {
                $id = self::integer($input['id'] ?? null);
                $tournament = $this->db->one('SELECT * FROM esm_tournaments WHERE id = ? FOR UPDATE', [$id]);
                if (!$tournament) throw new AppError('Dieses Turnier wurde nicht gefunden.', 404);
                if (!in_array($action, ['score', 'assign_lane', 'colors'], true)) $this->version((int) $tournament['version'], $input['version'] ?? null);
                match ($action) {
                    'decide', 'finals' => $this->groupAction($action, $tournament, $input, $userId),
                    'configure' => $this->configure($tournament, $input),
                    'generate' => $this->generate($tournament, $input),
                    'start', 'pause', 'resume', 'next', 'finish' => $this->transition($action, $tournament),
                    'score' => $matchVersion = $this->score($tournament, $input, $userId),
                    'colors' => $matchVersion = $this->colors($tournament, $input),
                    'assign_lane' => $this->assignLane($tournament, $input),
                    'rename_team' => $this->renameTeam($tournament, $input),
                    'visibility' => $this->visibility($tournament, $input),
                    'delete' => $this->delete($tournament, $input),
                    default => throw new AppError('Unbekannte Aktion.', 404),
                };
                if ($action !== 'delete') $this->db->query('UPDATE esm_tournaments SET version = version + 1 WHERE id = ?', [$id]);
            }
            $this->db->query('UPDATE esm_meta SET revision = revision + 1 WHERE id = 1');
            return ['id' => $action === 'delete' ? null : $id] + ($matchVersion === null ? [] : ['matchVersion' => $matchVersion]);
        });
    }

    private function groupAction(string $action, array $tournament, array $input, int $userId): void
    {
        $id = (int) $tournament['id'];
        $data = $this->readState($id, '', true)['data'];
        (new GroupService($this->db))->update($action, $tournament, $input, $data, $userId);
        if ($action === 'finals') $this->activateRound($id, (int) $tournament['current_round'] + 1);
    }

    private function configuration(array $input): array
    {
        $name = self::text($input['name'] ?? null, 160, 'Turniername');
        $date = $input['date'] ?? null;
        $parsed = is_string($date) ? \DateTimeImmutable::createFromFormat('!Y-m-d', $date) : false;
        if (!$parsed || $parsed->format('Y-m-d') !== $date || $date < '2000-01-01' || $date > '2199-12-31') throw new AppError('Bitte ein gültiges Turnierdatum zwischen 2000 und 2199 angeben.');
        $lanes = self::integer($input['lanes'] ?? null, 1, 32);
        $mode = $input['mode'] ?? 'round_robin';
        $endsPerMatch = self::integer(array_key_exists('endsPerMatch', $input) ? $input['endsPerMatch'] : 3, 1, 30);
        if (!in_array($mode, ['round_robin', 'knockout', 'groups'], true)) throw new AppError('Bitte einen gültigen Turniermodus wählen.');
        $teams = $input['teams'] ?? null;
        if ($mode === 'groups') GroupFormat::checkSize(is_array($teams) ? count($teams) : 0);
        if (!is_array($teams) || !array_is_list($teams) || count($teams) < 2 || count($teams) > 64) throw new AppError('Bitte 2 bis 64 Teams angeben.');
        $teams = array_map(static fn($value) => self::text($value, 100, 'Teamname'), $teams);
        if (count(array_unique(array_map('strtolower', $teams))) !== count($teams)) throw new AppError('Bitte unterschiedliche Teamnamen verwenden.');
        return compact('name', 'date', 'lanes', 'teams', 'mode', 'endsPerMatch');
    }

    private function insertTeamsAndLanes(int $id, array $fields): void
    {
        foreach ($fields['teams'] as $name) $this->db->query('INSERT INTO esm_teams (tournament_id, name) VALUES (?, ?)', [$id, $name]);
        for ($number = 1; $number <= $fields['lanes']; $number++) $this->db->query('INSERT INTO esm_lanes (tournament_id, number) VALUES (?, ?)', [$id, $number]);
    }

    private function clearSchedule(int $id): void
    {
        $this->db->query('UPDATE esm_tournaments SET group_data = NULL WHERE id = ?', [$id]);
        $this->db->query('DELETE FROM esm_bracket_nodes WHERE tournament_id = ?', [$id]);
        $this->db->query('DELETE FROM esm_matches WHERE tournament_id = ?', [$id]);
        $this->db->query('DELETE FROM esm_rounds WHERE tournament_id = ?', [$id]);
    }

    private function configure(array $tournament, array $input): void
    {
        if ($tournament['status'] !== 'draft') throw new AppError('Teams und Bahnanzahl können nur vor Turnierstart geändert werden.', 409);
        $fields = $this->configuration($input + ['mode' => $tournament['mode'], 'endsPerMatch' => (int) $tournament['ends_per_match']]);
        $hasPlan = (bool) $this->db->one('SELECT id FROM esm_rounds WHERE tournament_id = ? LIMIT 1', [$tournament['id']]);
        if ($hasPlan && ($input['confirmReset'] ?? false) !== true) throw new AppError('Bitte das Zurücksetzen des vorhandenen Spielplans bestätigen.', 409);
        $this->clearSchedule((int) $tournament['id']);
        $this->db->query('DELETE FROM esm_teams WHERE tournament_id = ?', [$tournament['id']]);
        $this->db->query('DELETE FROM esm_lanes WHERE tournament_id = ?', [$tournament['id']]);
        $this->insertTeamsAndLanes((int) $tournament['id'], $fields);
        $this->db->query('UPDATE esm_tournaments SET name = ?, event_date = ?, lane_count = ?, mode = ?, ends_per_match = ? WHERE id = ?', [$fields['name'], $fields['date'], $fields['lanes'], $fields['mode'], $fields['endsPerMatch'], $tournament['id']]);
    }

    private function generate(array $tournament, array $input): void
    {
        if ($tournament['status'] !== 'draft') throw new AppError('Der Spielplan kann nur vor Turnierstart erstellt werden.', 409);
        $existing = $this->db->one('SELECT id FROM esm_rounds WHERE tournament_id = ? LIMIT 1', [$tournament['id']]);
        if ($existing && ($input['confirmReset'] ?? false) !== true) throw new AppError('Bitte das Ersetzen des Spielplans bestätigen.', 409);
        $ids = array_map(static fn($row) => (int) $row['id'], $this->db->all('SELECT id FROM esm_teams WHERE tournament_id = ? ORDER BY id', [$tournament['id']]));
        if ($tournament['mode'] === 'knockout') {
            $this->clearSchedule((int) $tournament['id']);
            (new BracketService($this->db))->generate((int) $tournament['id'], $ids, (int) $tournament['lane_count']);
            return;
        }
        $groupMode = $tournament['mode'] === 'groups';
        if ($groupMode) [$state, $rounds] = GroupFormat::draw($ids, (int) $tournament['lane_count']);
        else $rounds = Scheduler::generate($ids, (int) $tournament['lane_count']);
        $lanes = [];
        foreach ($this->db->all('SELECT id, number FROM esm_lanes WHERE tournament_id = ?', [$tournament['id']]) as $lane) $lanes[$lane['number']] = (int) $lane['id'];
        $this->clearSchedule((int) $tournament['id']);
        if ($groupMode) (new GroupService($this->db))->store((int) $tournament['id'], $state);
        foreach ($rounds as $index => $games) {
            $this->db->query('INSERT INTO esm_rounds (tournament_id, number, label) VALUES (?, ?, ?)', [$tournament['id'], $index + 1, $groupMode ? 'Gruppenphase · Runde '.($index + 1) : null]);
            $roundId = (int) $this->db->pdo->lastInsertId();
            foreach ($games as $laneIndex => $game) $this->db->query('INSERT INTO esm_matches (tournament_id, round_id, lane_id, team_a, team_b, starts_with_b) VALUES (?, ?, ?, ?, ?, ?)', [$tournament['id'], $roundId, $lanes[$groupMode ? $laneIndex + 1 : $game['lane']], $game['a'], $game['b'], $game['first'] === $game['b'] ? 1 : 0]);
        }
    }

    private function transition(string $action, array $tournament): void
    {
        $id = (int) $tournament['id']; $status = $tournament['status'];
        if ($action === 'start') {
            if ($status !== 'draft') throw new AppError('Dieses Turnier wurde bereits gestartet.', 409);
            if (!$this->db->one('SELECT id FROM esm_matches WHERE tournament_id = ? LIMIT 1', [$id])) throw new AppError('Bitte zuerst einen Spielplan erstellen.');
            $this->activateRound($id, 1); return;
        }
        if ($action === 'pause' || $action === 'resume') {
            if ($status !== ($action === 'pause' ? 'running' : 'paused')) throw new AppError('Der Turnierstatus hat sich geändert. Bitte den aktuellen Stand laden.', 409);
            $this->db->query('UPDATE esm_tournaments SET status = ? WHERE id = ?', [$action === 'pause' ? 'paused' : 'running', $id]); return;
        }
        if (!in_array($status, ['running', 'paused'], true)) throw new AppError('Das Turnier läuft derzeit nicht.', 409);
        if ($action === 'finish') {
            $remaining = (int) $this->db->query("SELECT COUNT(*) FROM esm_matches WHERE tournament_id = ? AND status <> 'completed'", [$id])->fetchColumn();
            $pending = $tournament['mode'] === 'knockout' ? (int) $this->db->query("SELECT COUNT(*) FROM esm_bracket_nodes WHERE tournament_id = ? AND status = 'pending'", [$id])->fetchColumn() : 0;
            if ($tournament['mode'] === 'groups' && !$this->readState($id, '', true)['data']['placements']) throw new AppError('Bitte zuerst die Endrunde vollständig spielen.', 409);
            if ($remaining || $pending) throw new AppError('Vor dem Turnierabschluss müssen alle Begegnungen abgeschlossen sein.', 409);
            $this->db->query("UPDATE esm_tournaments SET status = 'completed' WHERE id = ?", [$id]); return;
        }
        if ($status !== 'running') throw new AppError('Bitte das Turnier vor dem nächsten Rundenstart fortsetzen.', 409);
        $remaining = (int) $this->db->query("SELECT COUNT(*) FROM esm_matches m JOIN esm_rounds r ON r.id = m.round_id WHERE m.tournament_id = ? AND r.number = ? AND m.status <> 'completed'", [$id, $tournament['current_round']])->fetchColumn();
        if ($remaining) throw new AppError('Zuerst müssen alle Begegnungen der aktuellen Runde abgeschlossen werden.', 409);
        $next = (int) $tournament['current_round'] + 1;
        if (!$this->db->one('SELECT id FROM esm_rounds WHERE tournament_id = ? AND number = ?', [$id, $next])) throw new AppError('Alle Runden sind gespielt. Bitte das Turnier abschließen.', 409);
        $this->activateRound($id, $next);
    }

    private function activateRound(int $id, int $number): void
    {
        $round = $this->db->one('SELECT id FROM esm_rounds WHERE tournament_id = ? AND number = ?', [$id, $number]);
        $this->db->query("UPDATE esm_rounds SET status = IF(EXISTS(SELECT 1 FROM esm_matches WHERE round_id = ? AND status <> 'completed'),'running','completed') WHERE id = ?", [$round['id'], $round['id']]);
        $this->db->query("UPDATE esm_matches SET status = 'live', version = version + 1 WHERE round_id = ? AND status <> 'completed'", [$round['id']]);
        $this->db->query("UPDATE esm_tournaments SET status = 'running', current_round = ? WHERE id = ?", [$number, $id]);
    }

    private function score(array $tournament, array $input, int $userId): int
    {
        $match = $this->getMatch($tournament, $input);
        if ($match['status'] === 'planned' || $tournament['status'] === 'draft') throw new AppError('Diese Begegnung wurde noch nicht gestartet.', 409);
        if (!is_bool($input['finish'] ?? null)) throw new AppError('Der Abschlussstatus ist ungültig.');
        $finish = $input['finish'];
        if ($match['status'] === 'completed' && !$finish) throw new AppError('Abgeschlossene Begegnungen müssen vollständig korrigiert werden.', 409);
        $knockout = $tournament['mode'] === 'knockout';
        $ends = Rules::validateEnds($input['ends'] ?? null, $finish, $knockout, (int) $tournament['ends_per_match']);
        $shootout = $input['shootout'] ?? null;
        if ($match['final_slot'] && $finish && Rules::winner($ends, (int) $tournament['ends_per_match']) === null) {
            if (!in_array($shootout, [(int)$match['team_a'], (int)$match['team_b']], true)) throw new AppError('Bitte den Sieger des Stechens auswählen.');
        } elseif ($shootout !== null) throw new AppError('Ein Stechen ist nur bei Gleichstand in der Endrunde möglich.');
        // API sides follow the displayed starting team; storage and bracket
        // winner calculations keep the canonical team_a < team_b order.
        if ($match['starts_with_b']) $ends = array_map('array_reverse', $ends);
        if ($knockout && $finish) (new BracketService($this->db))->winner((int) $tournament['id'], (int) $match['id'], $ends, (int) $tournament['ends_per_match']);
        $before = $this->db->all('SELECT number, score_a, score_b FROM esm_match_ends WHERE match_id = ? UNION ALL SELECT number, score_a, score_b FROM esm_decision_ends WHERE match_id = ? ORDER BY number', [$match['id'], $match['id']]);
        $this->db->query('DELETE FROM esm_match_ends WHERE match_id = ?', [$match['id']]);
        $this->db->query('DELETE FROM esm_decision_ends WHERE match_id = ?', [$match['id']]);
        foreach ($ends as $index => $end) if (Rules::validEnd($end)) {
            $table = $index < 3 ? 'esm_match_ends' : 'esm_decision_ends';
            $this->db->query("INSERT INTO {$table} (match_id, number, score_a, score_b) VALUES (?, ?, ?, ?)", [$match['id'], $index + 1, $end[0], $end[1]]);
        }
        $status = $finish ? 'completed' : 'live';
        $this->db->query('UPDATE esm_matches SET status = ?, shootout = ?, version = version + 1 WHERE id = ?', [$status, $shootout, $match['id']]);
        $this->db->query('INSERT INTO esm_result_changes (match_id, user_id, before_data, after_data) VALUES (?, ?, ?, ?)', [
            $match['id'], $userId,
            json_encode(['status' => $match['status'], 'ends' => $before, 'shootout' => $match['shootout']], JSON_THROW_ON_ERROR),
            json_encode(['status' => $status, 'ends' => $ends, 'shootout' => $shootout], JSON_THROW_ON_ERROR),
        ]);
        $remaining = (int) $this->db->query("SELECT COUNT(*) FROM esm_matches WHERE round_id = ? AND status <> 'completed'", [$match['round_id']])->fetchColumn();
        if (!$remaining) $this->db->query("UPDATE esm_rounds SET status = 'completed' WHERE id = ?", [$match['round_id']]);
        if ($knockout && $finish) (new BracketService($this->db))->refresh((int) $tournament['id']);
        if ($finish && $tournament['mode'] === 'groups') $this->groupAction('score', $tournament, $input, $userId);
        return (int) $match['version'] + 1;
    }

    private function visibility(array $tournament, array $input): void
    {
        if (!is_bool($input['hidden'] ?? null)) throw new AppError('Bitte die Ergebnissichtbarkeit angeben.');
        $this->db->query('UPDATE esm_tournaments SET scores_hidden = ? WHERE id = ?', [$input['hidden'] ? 1 : 0, $tournament['id']]);
    }

    private function getMatch(array $tournament, array $input): array
    {
        $match = $this->db->one('SELECT * FROM esm_matches WHERE id = ? AND tournament_id = ? FOR UPDATE', [self::integer($input['matchId'] ?? null), $tournament['id']]);
        if (!$match) throw new AppError('Die Begegnung wurde nicht gefunden.', 404);
        $this->version((int) $match['version'], $input['matchVersion'] ?? null);
        return $match;
    }

    private function assignLane(array $tournament, array $input): void
    {
        $match = $this->getMatch($tournament, $input);
        $laneNumber = self::integer($input['lane'] ?? null, 1, (int) $tournament['lane_count']);
        if ($match['final_slot']) {
            $data = $this->readState((int)$tournament['id'], '', true)['data'];
            $slots = $data['group']['slots'];
            $round = $slots[$match['final_slot']]['round'];
            foreach ($slots as $slot) {
                if ($slot['round'] === $round && $slot['lane'] === $laneNumber && in_array(null, $slot['pair'], true)) {
                    throw new AppError('Diese Bahn ist für eine noch offene Endrundenpaarung reserviert.');
                }
            }
        }
        $lane = $this->db->one('SELECT id FROM esm_lanes WHERE tournament_id = ? AND number = ?', [$tournament['id'], $laneNumber]);
        $other = $this->db->one('SELECT * FROM esm_matches WHERE round_id = ? AND lane_id = ? AND id <> ? FOR UPDATE', [$match['round_id'], $lane['id'], $match['id']]);
        foreach (array_filter([$match, $other]) as $game) {
            if ($game['status'] === 'completed' || $this->db->one('SELECT match_id FROM esm_match_ends WHERE match_id = ? LIMIT 1', [$game['id']])) throw new AppError('Bahnen können nur vor der ersten Ergebniseingabe geändert werden.', 409);
        }
        $this->db->query('UPDATE esm_matches SET lane_id = NULL WHERE id = ?', [$match['id']]);
        if ($other) $this->db->query('UPDATE esm_matches SET lane_id = ?, version = version + 1 WHERE id = ?', [$match['lane_id'], $other['id']]);
        $this->db->query('UPDATE esm_matches SET lane_id = ?, version = version + 1 WHERE id = ?', [$lane['id'], $match['id']]);
    }

    private function colors(array $tournament, array $input): int
    {
        $match = $this->getMatch($tournament, $input);
        $round = $this->db->one('SELECT number FROM esm_rounds WHERE id = ?', [$match['round_id']]);
        if (!in_array($tournament['status'], ['running', 'paused'], true) || (int) $round['number'] !== (int) $tournament['current_round'] || $match['status'] === 'planned') {
            throw new AppError('Teamfarben können nur in der aktuellen Turnierrunde gewählt werden.', 409);
        }
        $colors = $input['colors'] ?? null;
        if (!is_array($colors) || !array_is_list($colors) || count($colors) !== 2) throw new AppError('Bitte für beide Teams eine Farbe angeben.');
        foreach ($colors as $color) if (!in_array($color, [null, 'green', 'pink', 'yellow', 'blue'], true)) throw new AppError('Erlaubte Farben sind Grün, Pink, Gelb und Blau.');
        if ($match['starts_with_b']) $colors = array_reverse($colors);
        $this->db->query('UPDATE esm_matches SET color_a = ?, color_b = ?, version = version + 1 WHERE id = ?', [$colors[0], $colors[1], $match['id']]);
        return (int) $match['version'] + 1;
    }

    private function renameTeam(array $tournament, array $input): void
    {
        $name = self::text($input['name'] ?? null, 100, 'Teamname');
        $id = self::integer($input['teamId'] ?? null);
        if (!$this->db->one('SELECT id FROM esm_teams WHERE id = ? AND tournament_id = ?', [$id, $tournament['id']])) throw new AppError('Dieses Team wurde nicht gefunden.', 404);
        $this->db->query('UPDATE esm_teams SET name = ? WHERE id = ?', [$name, $id]);
    }

    private function delete(array $tournament, array $input): void
    {
        if (($input['confirmName'] ?? null) !== $tournament['name']) throw new AppError('Zum Löschen muss der vollständige Turniername bestätigt werden.');
        $id = (int) $tournament['id'];
        $this->clearSchedule($id);
        $this->db->query('DELETE FROM esm_teams WHERE tournament_id = ?', [$id]);
        $this->db->query('DELETE FROM esm_lanes WHERE tournament_id = ?', [$id]);
        $this->db->query('DELETE FROM esm_tournaments WHERE id = ?', [$id]);
    }

    private function version(int $current, mixed $provided): void
    {
        if (!is_int($provided) || $provided !== $current) throw new AppError('Der Stand wurde zwischenzeitlich geändert. Bitte neu laden und die Eingabe prüfen.', 409);
    }

    public static function integer(mixed $value, int $min = 1, int $max = PHP_INT_MAX): int
    {
        if (!is_int($value) || $value < $min || $value > $max) throw new AppError("Bitte eine ganze Zahl zwischen {$min} und {$max} angeben.");
        return $value;
    }

    public static function text(mixed $value, int $max, string $label): string
    {
        if (!is_string($value)) throw new AppError("{$label} fehlt.");
        $value = trim($value);
        $length = preg_match_all('/./us', $value);
        if ($value === '' || $length === false || $length > $max || preg_match('/[\x00-\x1f\x7f]/', $value)) throw new AppError("{$label} muss 1 bis {$max} gültige Zeichen enthalten.");
        return $value;
    }
}
