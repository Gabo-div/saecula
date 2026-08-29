-- +goose Up
-- Basic, flexible data for the saints the Catechism cites (Fathers and Doctors
-- of the Church). The liturgical facts — feast date, localized name, rank, and
-- the Doctor-of-the-Church title — are NOT stored here: they come from romcal
-- (apps/back/internal/calendar) via romcal_id, so they never drift. This table
-- holds only what romcal lacks. Graph relationships (CITES, WROTE) live in Neo4j.
CREATE TABLE IF NOT EXISTS saints (
    -- Citation key, e.g. "SAINT.AUGUSTINE" — same id as the graph node.
    id         TEXT PRIMARY KEY,
    -- General Roman calendar day id, e.g. "augustine_of_hippo_bishop". NULL when
    -- the saint has no feast there. May be a combined feast shared by two saints.
    romcal_id  TEXT,
    -- 'saint' (canonized) | 'father' (venerated Father, never formally canonized).
    -- Doctor-of-the-Church status is derived from romcal, not stored.
    role       TEXT NOT NULL,
    born       INT,   -- year; negative = BC
    died       INT,
    image_id   TEXT REFERENCES image_assets(id),
    meta       JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Santoral detail looks a saint up by the calendar day the user tapped. Not
-- unique: combined feasts map one romcal_id to two saints.
CREATE INDEX IF NOT EXISTS idx_saints_romcal ON saints (romcal_id);
