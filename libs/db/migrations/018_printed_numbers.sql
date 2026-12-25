-- +goose Up
-- An edition prints a verse with its own number, which is not always the one in the
-- id it shares with the other languages: "Have mercy on me, God" is Psalm 51:1 in the
-- English Bible and PSA.51.3 everywhere. The metadata holds that number when it is
-- another one; the title of a psalm has the number 0 where the edition does not count it.
ALTER TABLE text_documents
    ADD COLUMN chapter INT GENERATED ALWAYS AS (
        CASE WHEN entity_id ~ '^[A-Z0-9]+\.[0-9]+\.[0-9]+$'
             THEN COALESCE((metadata ->> 'chapter')::int, split_part(entity_id, '.', 2)::int) END) STORED,
    ADD COLUMN verse INT GENERATED ALWAYS AS (
        CASE WHEN entity_id ~ '^[A-Z0-9]+\.[0-9]+\.[0-9]+$'
             THEN COALESCE((metadata ->> 'verse')::int, split_part(entity_id, '.', 3)::int) END) STORED;

-- A chapter as an edition prints it: the ids of its verses can be of the next one.
CREATE INDEX idx_text_documents_chapter ON text_documents (chapter, entity_id varchar_pattern_ops);

-- The English verses that had the id of another verse, as in the importer.
CREATE TEMP TABLE moves (old_id TEXT, new_id TEXT, chapter INT, verse INT);
INSERT INTO moves
SELECT format('%s.%s.%s', book, chapter, verse) AS old_id,
       format('%s.%s.%s', book, to_chapter, to_first + verse - first) AS new_id,
       chapter, verse
FROM (VALUES
    ('GEN', 31, 55, 55, 32, 1), ('GEN', 32, 1, 32, 32, 2), ('EXO', 8, 1, 4, 7, 26),
    ('EXO', 8, 5, 32, 8, 1), ('EXO', 22, 1, 1, 21, 37), ('EXO', 22, 2, 31, 22, 1),
    ('LEV', 6, 1, 7, 5, 20), ('LEV', 6, 8, 30, 6, 1), ('NUM', 16, 36, 50, 17, 1),
    ('NUM', 17, 1, 13, 17, 16), ('NUM', 29, 40, 40, 30, 1), ('NUM', 30, 1, 16, 30, 2),
    ('DEU', 12, 32, 32, 13, 1), ('DEU', 13, 1, 18, 13, 2), ('DEU', 22, 30, 30, 23, 1),
    ('DEU', 23, 1, 25, 23, 2), ('DEU', 29, 1, 1, 28, 69), ('DEU', 29, 2, 29, 29, 1),
    ('1SA', 21, 1, 15, 21, 2), ('1SA', 23, 29, 29, 24, 1), ('1SA', 24, 1, 22, 24, 2),
    ('2SA', 18, 33, 33, 19, 1), ('2SA', 19, 1, 43, 19, 2), ('1KI', 4, 21, 34, 5, 1),
    ('1KI', 5, 1, 18, 5, 15), ('1KI', 22, 44, 53, 22, 45), ('2KI', 11, 21, 21, 12, 1),
    ('2KI', 12, 1, 21, 12, 2), ('1CH', 6, 1, 15, 5, 27), ('1CH', 6, 16, 81, 6, 1),
    ('1CH', 12, 5, 40, 12, 6), ('2CH', 2, 1, 1, 1, 18), ('2CH', 2, 2, 18, 2, 1), ('2CH', 14, 1, 1, 13, 23),
    ('2CH', 14, 2, 15, 14, 1), ('NEH', 4, 1, 6, 3, 33), ('NEH', 4, 7, 23, 4, 1), ('NEH', 7, 69, 69, 7, 73),
    ('NEH', 7, 70, 73, 7, 69), ('NEH', 9, 38, 38, 10, 1), ('NEH', 10, 1, 39, 10, 2),
    ('JDT', 16, 1, 1, 15, 14), ('JDT', 16, 2, 7, 16, 1), ('JOB', 41, 1, 8, 40, 25),
    ('JOB', 41, 9, 34, 41, 1), ('ECC', 5, 1, 1, 4, 17), ('ECC', 5, 2, 20, 5, 1),
    ('SNG', 6, 13, 13, 7, 1), ('SNG', 7, 1, 13, 7, 2), ('ISA', 9, 1, 1, 8, 23), ('ISA', 9, 2, 21, 9, 1),
    ('ISA', 63, 19, 19, 63, 20), ('ISA', 64, 1, 1, 63, 19), ('ISA', 64, 2, 12, 64, 1),
    ('JER', 9, 1, 1, 8, 23), ('JER', 9, 2, 26, 9, 1), ('BAR', 3, 35, 37, 3, 36), ('BAR', 6, 1, 1, 6, 73),
    ('BAR', 6, 2, 12, 6, 1), ('BAR', 6, 13, 13, 6, 74), ('BAR', 6, 14, 16, 6, 12),
    ('BAR', 6, 17, 17, 6, 15), ('BAR', 6, 18, 42, 6, 17), ('BAR', 6, 43, 43, 6, 42),
    ('BAR', 6, 51, 51, 6, 75), ('BAR', 6, 52, 55, 6, 51), ('BAR', 6, 56, 56, 6, 55),
    ('BAR', 6, 58, 58, 6, 76), ('BAR', 6, 59, 73, 6, 58), ('EZK', 20, 45, 49, 21, 1),
    ('EZK', 21, 1, 32, 21, 6), ('DAN', 4, 1, 3, 3, 98), ('DAN', 4, 4, 37, 4, 1), ('DAN', 5, 31, 31, 6, 1),
    ('DAN', 6, 1, 28, 6, 2), ('HOS', 1, 10, 11, 2, 1), ('HOS', 2, 1, 23, 2, 3), ('HOS', 11, 12, 12, 12, 1),
    ('HOS', 12, 1, 14, 12, 2), ('HOS', 13, 16, 16, 14, 1), ('HOS', 14, 1, 9, 14, 2),
    ('JOL', 2, 28, 32, 3, 1), ('JOL', 3, 1, 21, 4, 1), ('JON', 1, 17, 17, 2, 1), ('JON', 2, 1, 10, 2, 2),
    ('MIC', 5, 1, 1, 4, 14), ('MIC', 5, 2, 15, 5, 1), ('NAM', 1, 15, 15, 2, 1), ('NAM', 2, 1, 13, 2, 2),
    ('ZEC', 1, 18, 21, 2, 1), ('ZEC', 2, 1, 13, 2, 5), ('MAL', 4, 1, 6, 3, 19),
    ('ROM', 14, 24, 26, 16, 25), ('2CO', 13, 13, 13, 13, 14), ('2CO', 13, 14, 14, 13, 13)
) AS m (book, chapter, first, last, to_chapter, to_first),
generate_series(first, last) AS verse;

-- The verses saved from the English Bible, told by their text, follow it. Both
-- tables go through a "moved." id because the new id of one verse is the old one of
-- another.
UPDATE user_saved_verses s
SET entity_id = 'moved.' || new_id
FROM moves JOIN text_documents t ON t.entity_id = old_id AND t.translation_id = 'web_ce'
WHERE s.entity_id = old_id AND s.verse_text = t.raw_content;

-- A user has one standalone row per verse. When the verse was also saved in
-- another language, the English row stays as a group of its own.
UPDATE user_saved_verses s
SET entity_id = substr(entity_id, length('moved.') + 1),
    group_id = CASE
        WHEN group_id IS NULL AND EXISTS (
            SELECT 1 FROM user_saved_verses other
            WHERE other.user_id = s.user_id
              AND other.group_id IS NULL
              AND 'moved.' || other.entity_id = s.entity_id)
        THEN gen_random_uuid()
        ELSE group_id
    END
WHERE entity_id LIKE 'moved.%';

UPDATE text_documents
SET entity_id = 'moved.' || new_id,
    metadata = metadata || jsonb_build_object('chapter', moves.chapter, 'verse', moves.verse)
FROM moves
WHERE entity_id = old_id AND translation_id = 'web_ce';

UPDATE text_documents
SET entity_id = substr(entity_id, length('moved.') + 1)
WHERE entity_id LIKE 'moved.%';

-- The psalms saved from the English Bible read as it prints them again: 017 gave
-- their references the number of the id.
WITH titles (psalm, verses) AS (
    SELECT unnest(ARRAY[
        3, 4, 5, 6, 7, 8, 9, 12, 13, 18, 19, 20, 21, 22, 30, 31, 34, 36, 38, 39, 40,
        41, 42, 44, 45, 46, 47, 48, 49, 53, 55, 56, 57, 58, 59, 61, 62, 63, 64, 65, 67,
        68, 69, 70, 75, 76, 77, 80, 81, 83, 84, 85, 88, 89, 92, 102, 108, 140, 142]), 1
    UNION ALL
    SELECT unnest(ARRAY[51, 52, 54, 60]), 2
)
UPDATE user_saved_verses
SET reference = regexp_replace(reference, '\d+$', verse::text)
FROM titles, generate_series(1, 80) AS verse
WHERE entity_id = format('PSA.%s.%s', psalm, verse + verses)
  AND reference ~ '^Psalms? ';

DROP TABLE moves;
