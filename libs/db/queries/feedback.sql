-- name: AddFeedback :exec
INSERT INTO feedback (user_id, message, question, answer, platform, app_version)
VALUES ($1, $2, $3, $4, $5, $6);

-- name: ListFeedback :many
SELECT f.id, u.email, f.message, f.question, f.answer, f.platform, f.app_version, f.created_at
FROM feedback f
JOIN users u ON u.id = f.user_id
ORDER BY f.created_at DESC
LIMIT $1;
