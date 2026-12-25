-- +goose Up
-- Questions asked to the assistant per user and UTC day. Counted here and not in
-- chat_messages, where deleting a conversation would give the questions back.
CREATE TABLE chat_usage (
    user_id   uuid    NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    day       date    NOT NULL DEFAULT (now() AT TIME ZONE 'utc')::date,
    questions integer NOT NULL DEFAULT 1,
    PRIMARY KEY (user_id, day)
);

-- +goose Down
DROP TABLE chat_usage;
