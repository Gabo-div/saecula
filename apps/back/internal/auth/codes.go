package auth

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"math/big"
	"time"
)

//nolint:unused // consumed by Task 6 (PostgresCodeRepository) and Task 9 (handlers)
const (
	codeTTL            = 15 * time.Minute
	codeResendCooldown = 60 * time.Second
	maxCodeAttempts    = 5
)

// CodePurpose distinguishes what an auth_codes row is for; matches the
// database CHECK constraint.
type CodePurpose string

const (
	CodePurposeVerify CodePurpose = "verify"
	CodePurposeReset  CodePurpose = "reset"
)

// generateCode returns a cryptographically random 6-digit numeric code,
// zero-padded (e.g. "004821").
func generateCode() (string, error) {
	n, err := rand.Int(rand.Reader, big.NewInt(1_000_000))
	if err != nil {
		return "", fmt.Errorf("generate code: %w", err)
	}
	return fmt.Sprintf("%06d", n.Int64()), nil
}

// hashCode returns the sha256 hex digest of code. Plaintext codes are never
// persisted — only this hash.
func hashCode(code string) string {
	sum := sha256.Sum256([]byte(code))
	return hex.EncodeToString(sum[:])
}

// Code is an active auth_codes row.
type Code struct {
	ID        string
	CodeHash  string
	ExpiresAt time.Time
	Attempts  int
	CreatedAt time.Time
}

// CodeRepository stores and validates verification/reset codes.
type CodeRepository interface {
	// Create inserts a new code for userID/purpose, valid for codeTTL.
	Create(ctx context.Context, userID string, purpose CodePurpose, code string) error
	// Active returns the most recent unconsumed code for userID/purpose, or
	// ErrNoActiveCode if there is none.
	Active(ctx context.Context, userID string, purpose CodePurpose) (*Code, error)
	// Consume validates code against the active row (hash + expiry) and
	// marks it consumed on success. On mismatch it increments the row's
	// attempt counter and returns ErrInvalidCode.
	Consume(ctx context.Context, userID string, purpose CodePurpose, code string) error
}
