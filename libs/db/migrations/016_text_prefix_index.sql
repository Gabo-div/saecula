-- +goose Up
-- A chapter, the book titles and the Catechism are all read by the start of
-- entity_id (LIKE 'JHN.3.%'), which the primary key cannot serve unless the
-- database sorts by byte.
CREATE INDEX IF NOT EXISTS idx_text_documents_prefix
    ON text_documents (entity_id varchar_pattern_ops);
