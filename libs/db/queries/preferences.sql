-- name: GetPreferences :many
SELECT key, value FROM user_preferences WHERE user_id = $1;

-- name: UpsertPreference :exec
INSERT INTO user_preferences (user_id, key, value, updated_at)
VALUES ($1, $2, $3, now())
ON CONFLICT (user_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = now();

-- name: DeletePreference :exec
DELETE FROM user_preferences WHERE user_id = $1 AND key = $2;
