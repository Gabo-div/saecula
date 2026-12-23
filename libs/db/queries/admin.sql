-- name: AdminSearchEntities :many
-- Entities whose id contains the query or whose text matches it, id matches first.
SELECT entity_id
FROM text_documents
WHERE strpos(lower(entity_id), lower(sqlc.arg(query)::text)) > 0
   OR to_tsvector('simple_unaccent', raw_content) @@ plainto_tsquery('simple_unaccent', sqlc.arg(query)::text)
GROUP BY entity_id
ORDER BY (strpos(lower(entity_id), lower(sqlc.arg(query)::text)) > 0) DESC, entity_id
LIMIT sqlc.arg(lim);

-- name: AdminTextsForEntity :many
SELECT language_code, translation_id, raw_content, metadata
FROM text_documents
WHERE entity_id = $1
ORDER BY language_code, translation_id;

-- name: AdminUpsertText :exec
INSERT INTO text_documents (entity_id, language_code, translation_id, raw_content, metadata)
VALUES ($1, $2, $3, $4, $5)
ON CONFLICT (entity_id, language_code, translation_id)
DO UPDATE SET raw_content = EXCLUDED.raw_content, metadata = EXCLUDED.metadata;

-- name: AdminDeleteText :execrows
DELETE FROM text_documents
WHERE entity_id = $1 AND language_code = $2 AND translation_id = $3;
