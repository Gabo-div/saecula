-- +goose Up
-- A celebration of our own for one day. It takes the first place in the calendar,
-- which otherwise comes from romcal.
CREATE TABLE own_celebrations (
    feature_date date  PRIMARY KEY,
    names        jsonb NOT NULL, -- {"es": "…", "en": "…", "la": "…"}
    rank         text  NOT NULL,
    color        text  NOT NULL
);

-- +goose Down
DROP TABLE own_celebrations;
