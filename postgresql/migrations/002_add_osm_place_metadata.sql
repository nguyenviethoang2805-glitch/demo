BEGIN;

ALTER TABLE places
    ADD COLUMN IF NOT EXISTS source_url TEXT,
    ADD COLUMN IF NOT EXISTS photo_url TEXT,
    ALTER COLUMN address DROP NOT NULL,
    ALTER COLUMN is_open DROP NOT NULL,
    ALTER COLUMN is_open DROP DEFAULT;

ALTER TABLE places
    DROP CONSTRAINT IF EXISTS places_source_type_valid;

ALTER TABLE places
    ADD CONSTRAINT places_source_type_valid
    CHECK (source_type IN ('seed', 'nominatim', 'openstreetmap', 'user_submitted'));

COMMIT;
