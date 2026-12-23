-- name: CreateUser :one
INSERT INTO users (email, password_hash)
VALUES ($1, $2)
RETURNING id, role;

-- name: GetUserByEmail :one
SELECT id, password_hash, email_verified, role FROM users WHERE email = $1;

-- name: MarkEmailVerified :exec
UPDATE users SET email_verified = true WHERE id = $1;

-- name: UpdatePassword :exec
UPDATE users
SET password_hash = $2, password_changed_at = now()
WHERE id = $1;

-- name: UserRole :one
SELECT role FROM users WHERE id = $1;

-- name: PasswordChangedAt :one
SELECT password_changed_at FROM users WHERE id = $1;

-- name: CreateAuthCode :execrows
-- Inserts nothing once the account has max_per_day codes in the last 24 hours.
INSERT INTO auth_codes (user_id, purpose, code_hash, expires_at)
SELECT sqlc.arg(user_id)::uuid, sqlc.arg(purpose)::text, sqlc.arg(code_hash)::text, sqlc.arg(expires_at)::timestamptz
WHERE (
  SELECT count(*) FROM auth_codes recent
  WHERE recent.user_id = sqlc.arg(user_id)::uuid
    AND recent.purpose = sqlc.arg(purpose)::text
    AND recent.created_at > now() - interval '24 hours'
) < sqlc.arg(max_per_day)::int;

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
