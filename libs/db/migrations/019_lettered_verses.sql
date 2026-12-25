-- +goose Up
-- The Greek parts of Esther have ids of their own, from 101 on, shared by the editions
-- that print them with letters. The English Bible numbers them after the last verse,
-- where only it had those ids; the number it prints goes to the metadata.
UPDATE user_saved_verses
SET entity_id = format('EST.%s.%s', m.chapter, 101 + n - m.first)
FROM (VALUES (4, 18, 47), (10, 4, 14)) AS m (chapter, first, last),
     generate_series(m.first, m.last) AS n
WHERE entity_id = format('EST.%s.%s', m.chapter, n);

UPDATE text_documents
SET entity_id = format('EST.%s.%s', m.chapter, 101 + n - m.first),
    metadata = metadata || jsonb_build_object('chapter', m.chapter, 'verse', n)
FROM (VALUES (4, 18, 47), (10, 4, 14)) AS m (chapter, first, last),
     generate_series(m.first, m.last) AS n
WHERE entity_id = format('EST.%s.%s', m.chapter, n) AND translation_id = 'web_ce';

-- What the importer read as verses and is not: the menus between the books of the
-- psalms, a number that had lost a digit, and the verses that Sirach leaves out.
DELETE FROM text_documents
WHERE translation_id = 'nova_vulgata' AND entity_id IN (
    '1CH.11.0', 'PSA.41.42', 'PSA.41.60', 'PSA.72.73', 'PSA.89.90', 'PSA.106.107', 'PSA.106.123', 'PSA.106.140');
DELETE FROM text_documents
WHERE translation_id = 'web_ce' AND entity_id IN ('SIR.11.15', 'SIR.16.15', 'SIR.19.18', 'SIR.22.9', 'SIR.26.19');
