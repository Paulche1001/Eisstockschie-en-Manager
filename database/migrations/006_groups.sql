-- Gruppenphase mit Endrunde. Bestehende Spiele bleiben im bisherigen Eindeutigkeitsbereich.
ALTER TABLE esm_tournaments ADD COLUMN group_data MEDIUMTEXT NULL;
ALTER TABLE esm_matches ADD COLUMN final_slot VARCHAR(8) NOT NULL DEFAULT '';
ALTER TABLE esm_matches ADD COLUMN shootout INT UNSIGNED NULL;
ALTER TABLE esm_matches DROP INDEX esm_pair_once, ADD UNIQUE KEY esm_pair_once (tournament_id, team_a, team_b, final_slot);
UPDATE esm_meta SET schema_version = 6, revision = revision + 1 WHERE id = 1;
