-- name: RegisterDeviceToken :exec
INSERT INTO device_tokens (user_id, token, platform)
VALUES ($1, $2, $3)
ON CONFLICT (user_id, token) DO UPDATE SET platform = EXCLUDED.platform;

-- name: UnregisterDeviceToken :exec
DELETE FROM device_tokens WHERE user_id = $1 AND token = $2;
