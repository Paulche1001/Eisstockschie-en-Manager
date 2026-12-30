-- Farben gelten fuer eine Begegnung, neue Runden beginnen neutral.
ALTER TABLE esm_matches ADD COLUMN color_a VARCHAR(10) NULL AFTER starts_with_b;
ALTER TABLE esm_matches ADD COLUMN color_b VARCHAR(10) NULL AFTER color_a;
UPDATE esm_meta SET schema_version = 5, revision = revision + 1 WHERE id = 1;
