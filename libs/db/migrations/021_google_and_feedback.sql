-- +goose Up
-- An empty password_hash is an account without a password (opened with Google).
ALTER TABLE users ADD COLUMN google_sub text UNIQUE;

CREATE TABLE feedback (
    id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    message     text        NOT NULL,
    platform    text        NOT NULL,
    app_version text        NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX feedback_created_at_idx ON feedback (created_at DESC);

-- +goose Down
DROP TABLE feedback;
ALTER TABLE users DROP COLUMN google_sub;
