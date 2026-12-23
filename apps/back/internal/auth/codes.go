package auth

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"math/big"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"saecula/db/gen"
)

const (
	codeTTL            = 15 * time.Minute
	codeResendCooldown = 60 * time.Second
	maxCodeAttempts    = 5
	// maxCodesPerDay bounds how many guesses an account can receive in a day
	// (times maxCodeAttempts), and how much mail it can be sent.
	maxCodesPerDay = 10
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
	// Create inserts a new code for userID/purpose, valid for codeTTL. Returns
	// ErrTooManyCodes past maxCodesPerDay in a rolling 24 hours.
	Create(ctx context.Context, userID string, purpose CodePurpose, code string) error
	// Active returns the most recent unconsumed code for userID/purpose, or
	// ErrNoActiveCode if there is none.
	Active(ctx context.Context, userID string, purpose CodePurpose) (*Code, error)
	// Consume validates code against the active row (hash + expiry) and
	// marks it consumed on success. On mismatch it increments the row's
	// attempt counter and returns ErrInvalidCode.
	Consume(ctx context.Context, userID string, purpose CodePurpose, code string) error
}

var (
	ErrNoActiveCode    = errors.New("no active code")
	ErrInvalidCode     = errors.New("invalid code")
	ErrTooManyAttempts = errors.New("too many attempts")
	ErrTooManyCodes    = errors.New("too many codes requested")
)

type PostgresCodeRepository struct {
	q *gen.Queries
}

var _ CodeRepository = (*PostgresCodeRepository)(nil)

func NewPostgresCodeRepository(pool *pgxpool.Pool) *PostgresCodeRepository {
	return &PostgresCodeRepository{q: gen.New(pool)}
}

func (r *PostgresCodeRepository) Create(ctx context.Context, userID string, purpose CodePurpose, code string) error {
	rows, err := r.q.CreateAuthCode(ctx, gen.CreateAuthCodeParams{
		UserID:    userID,
		Purpose:   string(purpose),
		CodeHash:  hashCode(code),
		ExpiresAt: time.Now().Add(codeTTL),
		MaxPerDay: maxCodesPerDay,
	})
	if err != nil {
		return fmt.Errorf("insert auth code: %w", err)
	}
	if rows == 0 {
		return ErrTooManyCodes
	}
	return nil
}

func (r *PostgresCodeRepository) Active(ctx context.Context, userID string, purpose CodePurpose) (*Code, error) {
	row, err := r.q.ActiveAuthCode(ctx, gen.ActiveAuthCodeParams{UserID: userID, Purpose: string(purpose)})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNoActiveCode
	}
	if err != nil {
		return nil, fmt.Errorf("select active auth code: %w", err)
	}
	return &Code{ID: row.ID, CodeHash: row.CodeHash, ExpiresAt: row.ExpiresAt, Attempts: int(row.Attempts), CreatedAt: row.CreatedAt}, nil
}

func (r *PostgresCodeRepository) Consume(ctx context.Context, userID string, purpose CodePurpose, code string) error {
	active, err := r.Active(ctx, userID, purpose)
	if err != nil {
		return err
	}
	if active.Attempts >= maxCodeAttempts {
		return ErrTooManyAttempts
	}

	rows, err := r.q.ConsumeAuthCode(ctx, gen.ConsumeAuthCodeParams{ID: active.ID, CodeHash: hashCode(code)})
	if err != nil {
		return fmt.Errorf("consume auth code: %w", err)
	}
	if rows == 0 {
		// Conditioned on attempts < maxCodeAttempts in the SQL itself, so
		// concurrent wrong guesses can't push the counter past the cap no
		// matter how many land in the same race window — the read above is
		// just a fast-path that skips the round-trip once already capped.
		if _, incErr := r.q.IncrementAuthCodeAttempts(ctx, gen.IncrementAuthCodeAttemptsParams{ID: active.ID, Attempts: maxCodeAttempts}); incErr != nil {
			return fmt.Errorf("increment auth code attempts: %w", incErr)
		}
		return ErrInvalidCode
	}

	// A successful consume invalidates any other still-active code for this
	// (user, purpose) — otherwise an older, unconsumed code from an earlier
	// resend stays a live credential for the rest of its TTL.
	if err := r.q.InvalidateOtherAuthCodes(ctx, gen.InvalidateOtherAuthCodesParams{UserID: userID, Purpose: string(purpose)}); err != nil {
		return fmt.Errorf("invalidate other auth codes: %w", err)
	}
	return nil
}
