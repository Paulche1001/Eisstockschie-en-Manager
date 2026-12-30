-- Vor dem Import eine Datenbanksicherung erstellen. Nur für Schema 1.
ALTER TABLE esm_tournaments ADD COLUMN mode VARCHAR(16) NOT NULL DEFAULT 'round_robin';
ALTER TABLE esm_tournaments ADD COLUMN scores_hidden TINYINT NOT NULL DEFAULT 0;
ALTER TABLE esm_rounds ADD COLUMN stage INT UNSIGNED NOT NULL DEFAULT 0;
ALTER TABLE esm_rounds ADD COLUMN label VARCHAR(100) NULL;

CREATE TABLE IF NOT EXISTS esm_decision_ends (
  match_id INT UNSIGNED NOT NULL,
  number SMALLINT UNSIGNED NOT NULL,
  score_a TINYINT UNSIGNED NOT NULL,
  score_b TINYINT UNSIGNED NOT NULL,
  PRIMARY KEY (match_id, number),
  FOREIGN KEY (match_id) REFERENCES esm_matches(id) ON DELETE CASCADE,
  CHECK (number BETWEEN 4 AND 255),
  CHECK (score_a IN (0,3,5,6) AND score_b IN (0,3,5,6) AND (score_a = 0 OR score_b = 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS esm_bracket_nodes (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  tournament_id INT UNSIGNED NOT NULL,
  stage INT UNSIGNED NOT NULL,
  position INT UNSIGNED NOT NULL,
  kind VARCHAR(16) NOT NULL DEFAULT 'main',
  slot_order INT UNSIGNED NOT NULL DEFAULT 0,
  team_a INT UNSIGNED NULL,
  team_b INT UNSIGNED NULL,
  winner INT UNSIGNED NULL,
  loser INT UNSIGNED NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'pending',
  match_id INT UNSIGNED NULL UNIQUE,
  UNIQUE KEY esm_bracket_position (tournament_id, stage, kind, position),
  FOREIGN KEY (tournament_id) REFERENCES esm_tournaments(id) ON DELETE CASCADE,
  FOREIGN KEY (tournament_id, team_a) REFERENCES esm_teams(tournament_id, id),
  FOREIGN KEY (tournament_id, team_b) REFERENCES esm_teams(tournament_id, id),
  FOREIGN KEY (tournament_id, winner) REFERENCES esm_teams(tournament_id, id),
  FOREIGN KEY (tournament_id, loser) REFERENCES esm_teams(tournament_id, id),
  FOREIGN KEY (match_id) REFERENCES esm_matches(id) ON DELETE SET NULL,
  CHECK (kind IN ('main','bronze')),
  CHECK (status IN ('pending','bye','completed'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

UPDATE esm_meta SET schema_version = 2, revision = revision + 1 WHERE id = 1;
