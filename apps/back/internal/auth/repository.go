package auth

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"saecula/db/gen"
)

// Domain errors the handler maps to HTTP statuses. Repository
// implementations must translate their driver errors into these.
var (
	ErrEmailTaken   = errors.New("email already registered")
	ErrUserNotFound = errors.New("user not found")
)

// User is the credential record needed by the auth flows.
type User struct {
	ID            string
	Email         string
	PasswordHash  string
	EmailVerified bool
	Role          string
}

// RoleAdmin grants access to /api/admin; matches the database CHECK constraint.
const RoleAdmin = "admin"

// UserRepository abstracts credential storage so handlers never touch a
// concrete database. Swap the implementation freely in tests.
type UserRepository interface {
	// Create persists a new user and returns it with its generated ID.
	// Returns ErrEmailTaken when the email is already registered.
	Create(ctx context.Context, email, passwordHash string) (*User, error)
	// ByEmail returns ErrUserNotFound when no user has that email.
	ByEmail(ctx context.Context, email string) (*User, error)
	// MarkEmailVerified sets email_verified = true for userID.
	MarkEmailVerified(ctx context.Context, userID string) error
	// UpdatePassword sets a new password hash and bumps password_changed_at,
	// which invalidates every token issued before the call.
	UpdatePassword(ctx context.Context, userID, passwordHash string) error
	// PasswordChangedAt is used by the auth middleware to reject tokens
	// issued before the account's last password change.
	PasswordChangedAt(ctx context.Context, userID string) (time.Time, error)
	// Role returns the user's current role.
	Role(ctx context.Context, userID string) (string, error)
}

const uniqueViolationCode = "23505"

// PostgresUserRepository is the pgx-backed UserRepository.
type PostgresUserRepository struct {
	q *gen.Queries
}

// Compile-time check that the implementation satisfies the interface.
var _ UserRepository = (*PostgresUserRepository)(nil)

func NewPostgresUserRepository(pool *pgxpool.Pool) *PostgresUserRepository {
	return &PostgresUserRepository{q: gen.New(pool)}
}

func (r *PostgresUserRepository) Create(ctx context.Context, email, passwordHash string) (*User, error) {
	row, err := r.q.CreateUser(ctx, gen.CreateUserParams{Email: email, PasswordHash: passwordHash})
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == uniqueViolationCode {
			return nil, ErrEmailTaken
		}
		return nil, fmt.Errorf("insert user: %w", err)
	}
	return &User{ID: row.ID, Email: email, PasswordHash: passwordHash, Role: row.Role}, nil
}

func (r *PostgresUserRepository) ByEmail(ctx context.Context, email string) (*User, error) {
	row, err := r.q.GetUserByEmail(ctx, email)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrUserNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("select user: %w", err)
	}
	return &User{ID: row.ID, Email: email, PasswordHash: row.PasswordHash, EmailVerified: row.EmailVerified, Role: row.Role}, nil
}

func (r *PostgresUserRepository) MarkEmailVerified(ctx context.Context, userID string) error {
	if err := r.q.MarkEmailVerified(ctx, userID); err != nil {
		return fmt.Errorf("mark email verified: %w", err)
	}
	return nil
}

func (r *PostgresUserRepository) UpdatePassword(ctx context.Context, userID, passwordHash string) error {
	if err := r.q.UpdatePassword(ctx, gen.UpdatePasswordParams{ID: userID, PasswordHash: passwordHash}); err != nil {
		return fmt.Errorf("update password: %w", err)
	}
	return nil
}

func (r *PostgresUserRepository) PasswordChangedAt(ctx context.Context, userID string) (time.Time, error) {
	t, err := r.q.PasswordChangedAt(ctx, userID)
	if err != nil {
		return time.Time{}, fmt.Errorf("select password_changed_at: %w", err)
	}
	return t, nil
}

func (r *PostgresUserRepository) Role(ctx context.Context, userID string) (string, error) {
	role, err := r.q.UserRole(ctx, userID)
	if err != nil {
		return "", fmt.Errorf("select role: %w", err)
	}
	return role, nil
}
