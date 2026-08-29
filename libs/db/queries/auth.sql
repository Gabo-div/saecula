-- name: CreateUser :one
INSERT INTO users (email, password_hash)
VALUES ($1, $2)
RETURNING id;

-- name: GetUserByEmail :one
SELECT id, password_hash, email_verified FROM users WHERE email = $1;

-- name: MarkEmailVerified :exec
UPDATE users SET email_verified = true WHERE id = $1;

-- name: UpdatePassword :exec
UPDATE users
SET password_hash = $2, password_changed_at = now()
WHERE id = $1;

-- name: PasswordChangedAt :one
SELECT password_changed_at FROM users WHERE id = $1;

-- name: CreateAuthCode :exec
INSERT INTO auth_codes (user_id, purpose, code_hash, expires_at)
VALUES ($1, $2, $3, $4);

-- name: ActiveAuthCode :one
SELECT id, code_hash, expires_at, attempts, created_at
FROM auth_codes
WHERE user_id = $1 AND purpose = $2 AND consumed_at IS NULL
ORDER BY created_at DESC
LIMIT 1;

-- name: ConsumeAuthCode :execrows
UPDATE auth_codes
SET consumed_at = now()
WHERE id = $1 AND code_hash = $2 AND consumed_at IS NULL AND expires_at > now();

-- name: IncrementAuthCodeAttempts :execrows
UPDATE auth_codes SET attempts = attempts + 1
WHERE id = $1 AND attempts < $2;

-- name: InvalidateOtherAuthCodes :exec
UPDATE auth_codes SET consumed_at = now()
WHERE user_id = $1 AND purpose = $2 AND consumed_at IS NULL;
