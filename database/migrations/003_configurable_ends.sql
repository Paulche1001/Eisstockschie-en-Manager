-- Vor dem Import eine Datenbanksicherung erstellen. Nur für Schema 2.
ALTER TABLE esm_tournaments ADD COLUMN ends_per_match TINYINT UNSIGNED NOT NULL DEFAULT 3;
UPDATE esm_meta SET schema_version = 3, revision = revision + 1 WHERE id = 1;
