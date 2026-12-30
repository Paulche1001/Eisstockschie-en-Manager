-- Bestehende Paarungen und Punkte bleiben unveraendert.
-- Die interne kanonische Teamreihenfolge bleibt erhalten.
ALTER TABLE esm_matches ADD COLUMN starts_with_b TINYINT NOT NULL DEFAULT 0 AFTER team_b;
UPDATE esm_meta SET schema_version = 4, revision = revision + 1 WHERE id = 1;
