-- name: ListSaints :many
-- Every curated saint with its portrait variants and (for saints romcal
-- doesn't cover) the authored localized name. Names for romcal saints are
-- resolved from the calendar at read time.
SELECT s.id, s.romcal_id, s.role, s.image_id,
       ia.variants AS image_variants,
       td.raw_content AS authored_name
FROM saints s
LEFT JOIN image_assets ia ON ia.id = s.image_id
LEFT JOIN text_documents td ON td.entity_id = s.id
     AND td.translation_id = 'saecula' AND td.language_code = sqlc.arg(lang)::text
ORDER BY s.id;

-- name: SaintByKey :one
-- Look a saint up by our id (SAINT.*) or by a romcal calendar day id, so the
-- santoral and the explore index share one endpoint.
SELECT s.id, s.romcal_id, s.role, s.born, s.died, s.image_id,
       ia.variants AS image_variants,
       td.raw_content AS authored_name
FROM saints s
LEFT JOIN image_assets ia ON ia.id = s.image_id
LEFT JOIN text_documents td ON td.entity_id = s.id
     AND td.translation_id = 'saecula' AND td.language_code = sqlc.arg(lang)::text
WHERE s.id = sqlc.arg(key)::text OR s.romcal_id = sqlc.arg(key)::text
ORDER BY s.id
LIMIT 1;

-- name: SaintsByIDs :many
-- Resolve a set of saints (for the citations of a catechism page).
SELECT s.id, s.romcal_id, s.role, s.image_id,
       ia.variants AS image_variants,
       td.raw_content AS authored_name
FROM saints s
LEFT JOIN image_assets ia ON ia.id = s.image_id
LEFT JOIN text_documents td ON td.entity_id = s.id
     AND td.translation_id = 'saecula' AND td.language_code = sqlc.arg(lang)::text
WHERE s.id = ANY(sqlc.arg(ids)::text[]);

-- name: SaintRomcalIDs :many
-- The romcal day ids that map to a saint, so the santoral can make only those
-- rows tappable (feasts of the Lord/Mary have none).
SELECT DISTINCT romcal_id FROM saints WHERE romcal_id IS NOT NULL ORDER BY romcal_id;

-- name: TextTitles :many
-- Authored localized titles/names for a set of entity ids (works or saints).
SELECT entity_id, raw_content
FROM text_documents
WHERE entity_id = ANY(sqlc.arg(ids)::text[])
  AND translation_id = 'saecula' AND language_code = sqlc.arg(lang)::text;
