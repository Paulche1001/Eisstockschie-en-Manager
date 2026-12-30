-- Eisstockturnier-Manager, Schema 6. In einer LEEREN Datenbank importieren.
-- Kein CREATE DATABASE / DROP TABLE: geeignet für IONOS phpMyAdmin.
SET NAMES utf8mb4;

CREATE TABLE esm_meta (
  id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  schema_version INT UNSIGNED NOT NULL,
  revision BIGINT UNSIGNED NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO esm_meta (id, schema_version, revision) VALUES (1, 1, 1);

CREATE TABLE esm_users (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(80) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  active TINYINT NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE esm_login_attempts (
  fingerprint CHAR(64) NOT NULL PRIMARY KEY,
  attempts INT UNSIGNED NOT NULL DEFAULT 0,
  window_start BIGINT UNSIGNED NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE esm_tournaments (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  event_date DATE NOT NULL,
  lane_count TINYINT UNSIGNED NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'draft',
  current_round INT UNSIGNED NOT NULL DEFAULT 0,
  version INT UNSIGNED NOT NULL DEFAULT 1,
  created_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES esm_users(id) ON DELETE SET NULL,
  CHECK (status IN ('draft','running','paused','completed')),
  CHECK (lane_count BETWEEN 1 AND 32)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE esm_teams (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  tournament_id INT UNSIGNED NOT NULL,
  name VARCHAR(100) NOT NULL,
  UNIQUE KEY esm_team_parent (tournament_id, id),
  UNIQUE KEY esm_team_name (tournament_id, name),
  FOREIGN KEY (tournament_id) REFERENCES esm_tournaments(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE esm_lanes (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  tournament_id INT UNSIGNED NOT NULL,
  number TINYINT UNSIGNED NOT NULL,
  UNIQUE KEY esm_lane_number (tournament_id, number),
  UNIQUE KEY esm_lane_parent (tournament_id, id),
  FOREIGN KEY (tournament_id) REFERENCES esm_tournaments(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE esm_rounds (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  tournament_id INT UNSIGNED NOT NULL,
  number INT UNSIGNED NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'planned',
  UNIQUE KEY esm_round_number (tournament_id, number),
  UNIQUE KEY esm_round_parent (tournament_id, id),
  FOREIGN KEY (tournament_id) REFERENCES esm_tournaments(id) ON DELETE CASCADE,
  CHECK (status IN ('planned','running','completed'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE esm_matches (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  tournament_id INT UNSIGNED NOT NULL,
  round_id INT UNSIGNED NOT NULL,
  lane_id INT UNSIGNED NULL,
  team_a INT UNSIGNED NOT NULL,
  team_b INT UNSIGNED NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'planned',
  version INT UNSIGNED NOT NULL DEFAULT 1,
  UNIQUE KEY esm_pair_once (tournament_id, team_a, team_b),
  UNIQUE KEY esm_round_lane (round_id, lane_id),
  FOREIGN KEY (tournament_id) REFERENCES esm_tournaments(id) ON DELETE CASCADE,
  FOREIGN KEY (tournament_id, round_id) REFERENCES esm_rounds(tournament_id, id),
  FOREIGN KEY (tournament_id, lane_id) REFERENCES esm_lanes(tournament_id, id),
  FOREIGN KEY (tournament_id, team_a) REFERENCES esm_teams(tournament_id, id),
  FOREIGN KEY (tournament_id, team_b) REFERENCES esm_teams(tournament_id, id),
  CHECK (team_a < team_b),
  CHECK (status IN ('planned','live','completed'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE esm_match_ends (
  match_id INT UNSIGNED NOT NULL,
  number TINYINT UNSIGNED NOT NULL,
  score_a TINYINT UNSIGNED NOT NULL,
  score_b TINYINT UNSIGNED NOT NULL,
  PRIMARY KEY (match_id, number),
  FOREIGN KEY (match_id) REFERENCES esm_matches(id) ON DELETE CASCADE,
  CHECK (number BETWEEN 1 AND 3),
  CHECK (score_a IN (0,3,5,6) AND score_b IN (0,3,5,6) AND (score_a = 0 OR score_b = 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE esm_result_changes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  match_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NULL,
  before_data TEXT NOT NULL,
  after_data TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (match_id) REFERENCES esm_matches(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES esm_users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Erweiterungen für Schema 2.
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

-- Erweiterung für Schema 3.
ALTER TABLE esm_tournaments ADD COLUMN ends_per_match TINYINT UNSIGNED NOT NULL DEFAULT 3;
UPDATE esm_meta SET schema_version = 3, revision = revision + 1 WHERE id = 1;

-- Erweiterung fuer Schema 4.
ALTER TABLE esm_matches ADD COLUMN starts_with_b TINYINT NOT NULL DEFAULT 0 AFTER team_b;
UPDATE esm_meta SET schema_version = 4, revision = revision + 1 WHERE id = 1;

-- Erweiterung fuer Schema 5.
ALTER TABLE esm_matches ADD COLUMN color_a VARCHAR(10) NULL AFTER starts_with_b;
ALTER TABLE esm_matches ADD COLUMN color_b VARCHAR(10) NULL AFTER color_a;
UPDATE esm_meta SET schema_version = 5, revision = revision + 1 WHERE id = 1;

-- Gruppenphase mit Endrunde. Bestehende Spiele bleiben im bisherigen Eindeutigkeitsbereich.
ALTER TABLE esm_tournaments ADD COLUMN group_data MEDIUMTEXT NULL;
ALTER TABLE esm_matches ADD COLUMN final_slot VARCHAR(8) NOT NULL DEFAULT '';
ALTER TABLE esm_matches ADD COLUMN shootout INT UNSIGNED NULL;
ALTER TABLE esm_matches DROP INDEX esm_pair_once, ADD UNIQUE KEY esm_pair_once (tournament_id, team_a, team_b, final_slot);
UPDATE esm_meta SET schema_version = 6, revision = revision + 1 WHERE id = 1;
