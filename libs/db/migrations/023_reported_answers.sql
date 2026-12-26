-- +goose Up
-- What the assistant answered, and to which question, when the message reports it.
ALTER TABLE feedback
    ADD COLUMN question text NOT NULL DEFAULT '',
    ADD COLUMN answer   text NOT NULL DEFAULT '';

-- +goose Down
ALTER TABLE feedback
    DROP COLUMN question,
    DROP COLUMN answer;
