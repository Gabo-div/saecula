-- +goose Up
-- The English Bible now counts a psalm's title as its first verse, or its first
-- two, like the other editions and the lectionary. The psalms saved from it move
-- to the new number of their text. They are the ones whose reference reads
-- "Psalms 51:1": it is "Salmos" in Spanish and "LIBER PSALMORUM" in Latin.
--
-- They go through a "moved." id because the new number of one verse is the old
-- number of another.
WITH titles (psalm, verses) AS (
    SELECT unnest(ARRAY[
        3, 4, 5, 6, 7, 8, 9, 12, 13, 18, 19, 20, 21, 22, 30, 31, 34, 36, 38, 39, 40,
        41, 42, 44, 45, 46, 47, 48, 49, 53, 55, 56, 57, 58, 59, 61, 62, 63, 64, 65, 67,
        68, 69, 70, 75, 76, 77, 80, 81, 83, 84, 85, 88, 89, 92, 102, 108, 140, 142]), 1
    UNION ALL
    SELECT unnest(ARRAY[51, 52, 54, 60]), 2
)
UPDATE user_saved_verses s
SET entity_id = format('moved.PSA.%s.%s', psalm, split_part(entity_id, '.', 3)::int + verses),
    reference = regexp_replace(reference, '\d+$', (split_part(entity_id, '.', 3)::int + verses)::text)
FROM titles
WHERE entity_id ~ '^PSA\.\d+\.\d+$'
  AND split_part(entity_id, '.', 2) = psalm::text
  AND reference ~ '^Psalms? '
  -- English splits this verse in two; its second half keeps the number.
  AND entity_id <> 'PSA.13.6';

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

-- The verses of the day filled in from the built-in rotation, which had these two
-- in the English numbering.
UPDATE daily_features
SET verse_ids = array_replace(array_replace(verse_ids, 'PSA.46.1', 'PSA.46.2'), 'PSA.34.8', 'PSA.34.9')
WHERE verse_ids && ARRAY['PSA.46.1', 'PSA.34.8'];
