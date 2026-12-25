-- name: CuratedDays :many
SELECT df.feature_date, df.verse_ids, df.catechism_numbers, df.image_asset_id, ia.variants
FROM daily_features df
LEFT JOIN image_assets ia ON ia.id = df.image_asset_id
WHERE df.feature_date BETWEEN sqlc.arg(first_day)::date AND sqlc.arg(last_day)::date
ORDER BY df.feature_date;

-- name: SaveCuratedDay :exec
INSERT INTO daily_features (feature_date, verse_ids, catechism_numbers, image_asset_id)
VALUES ($1, $2, $3, $4)
ON CONFLICT (feature_date)
DO UPDATE SET verse_ids = EXCLUDED.verse_ids, catechism_numbers = EXCLUDED.catechism_numbers,
              image_asset_id = EXCLUDED.image_asset_id, image_url = NULL;

-- name: DeleteCuratedDay :exec
DELETE FROM daily_features WHERE feature_date = $1;

-- name: OwnCelebrations :many
SELECT feature_date, names, rank, color
FROM own_celebrations
WHERE feature_date BETWEEN sqlc.arg(first_day)::date AND sqlc.arg(last_day)::date;

-- name: SaveOwnCelebration :exec
INSERT INTO own_celebrations (feature_date, names, rank, color)
VALUES ($1, $2, $3, $4)
ON CONFLICT (feature_date)
DO UPDATE SET names = EXCLUDED.names, rank = EXCLUDED.rank, color = EXCLUDED.color;

-- name: DeleteOwnCelebration :exec
DELETE FROM own_celebrations WHERE feature_date = $1;

-- name: EntitiesWithoutEveryLanguage :many
SELECT wanted.id::text AS id
FROM unnest(sqlc.arg(ids)::text[]) AS wanted (id)
WHERE (SELECT count(DISTINCT td.language_code) FROM text_documents td WHERE td.entity_id = wanted.id)
      < sqlc.arg(languages)::int;

-- name: ListPictures :many
-- The catalogue with where each picture is used, the newest first.
SELECT ia.id, ia.title, ia.artist, ia.source_url, ia.license, ia.license_url, ia.attribution,
       ia.variants, ia.is_background,
       (SELECT count(*) FROM daily_features df WHERE df.image_asset_id = ia.id)::int AS days,
       COALESCE((SELECT max(df.feature_date)::text FROM daily_features df WHERE df.image_asset_id = ia.id), '')::text AS last_day,
       ARRAY(SELECT s.id FROM saints s WHERE s.image_id = ia.id ORDER BY s.id)::text[] AS saint_ids
FROM image_assets ia
ORDER BY ia.created_at DESC, ia.id;

-- name: AddPicture :exec
INSERT INTO image_assets (id, title, artist, source_url, license, license_url, attribution, variants, is_background)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9);

-- name: UpdatePicture :execrows
UPDATE image_assets
SET title = $2, artist = $3, source_url = $4, license = $5, license_url = $6, attribution = $7, is_background = $8
WHERE id = $1;

-- name: PictureVariants :one
SELECT variants FROM image_assets WHERE id = $1;

-- name: DeletePicture :execrows
DELETE FROM image_assets WHERE id = $1;

-- name: CuratedSaints :many
SELECT s.id, s.romcal_id, s.role, s.born, s.died, s.image_id, ia.variants AS image_variants,
       COALESCE((SELECT jsonb_object_agg(td.language_code, td.raw_content)
                 FROM text_documents td
                 WHERE td.entity_id = s.id AND td.translation_id = 'saecula'), '{}'::jsonb)::jsonb AS names
FROM saints s
LEFT JOIN image_assets ia ON ia.id = s.image_id
ORDER BY s.id;

-- name: AddSaint :exec
INSERT INTO saints (id, romcal_id, role, born, died, image_id)
VALUES ($1, $2, $3, $4, $5, $6);

-- name: UpdateSaint :execrows
UPDATE saints SET romcal_id = $2, role = $3, born = $4, died = $5, image_id = $6
WHERE id = $1;
