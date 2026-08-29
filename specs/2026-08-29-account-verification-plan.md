# Account Verification & Password Recovery Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make new accounts require a 6-digit emailed code before they can log in, and let any user reset a forgotten password with the same code mechanism, invalidating old sessions on reset.

**Architecture:** A new `auth_codes` table backs both flows (`purpose = 'verify' | 'reset'`); a new `internal/mailer` package sends the codes via Resend (or logs them in dev). `internal/auth` grows a `CodeRepository`, gets `UserRepository`/`Middleware` extensions for `email_verified` and `password_changed_at`, and its handlers change shape: `Register` no longer returns a token, `Login` rejects unverified accounts, and four new endpoints drive the verify/reset flows. The mobile `LoginScreen` grows a local mode state machine (no new navigation stack exists pre-auth today) to walk the user through verify and reset.

**Tech Stack:** Go 1.25 (chi, pgx/v5, sqlc, goose, golang-jwt, bcrypt), Postgres, React Native + Expo (axios, zustand, tamagui, react-i18next).

**Spec:** `specs/2026-08-29-account-verification-design.md`

## Global Constraints

- Code format: 6-digit numeric, generated with `crypto/rand`.
- Code TTL: 15 minutes. Resend cooldown: 60 seconds. Max failed confirm attempts per code: 5.
- Every code-confirm failure (wrong, expired, exhausted) returns the same generic `400 {"error": "invalid or expired code"}` — never distinguish the reason.
- `verify/request` and `password/forgot` always return `200` regardless of whether the account exists or is already verified (no enumeration), except `429` on cooldown.
- `code_hash` stored is sha256 of the code — plaintext is never persisted.
- Migration file goes in `libs/db/migrations/` (goose-style, `-- +goose Up` header) — `apps/back/migrations/` is a stray empty directory, not the real one.
- No new Go dependency for the mailer — plain `net/http` against Resend's REST API.

---

## File Structure

Backend (`apps/back`, module `saecula/back`; schema lives in `saecula/db`):

- `libs/db/migrations/013_email_verification.sql` — new table + two new user columns.
- `libs/db/queries/auth.sql` — new sqlc queries (codes + user columns); `libs/db/gen/auth.sql.go` regenerated.
- `apps/back/internal/config/config.go` — `ResendAPIKey`, `EmailFrom` fields + production validation.
- `apps/back/internal/mailer/mailer.go` — `Mailer` interface + `LoggingMailer` (dev fallback).
- `apps/back/internal/mailer/resend.go` — `ResendMailer` (real HTTP calls).
- `apps/back/internal/auth/codes.go` — code generation/hashing + `CodeRepository` interface + Postgres implementation.
- `apps/back/internal/auth/repository.go` — extend `User` (`EmailVerified`), `UserRepository` (new methods).
- `apps/back/internal/auth/jwt.go` — `PasswordChangeChecker` interface, `Middleware` gains a parameter.
- `apps/back/internal/auth/handlers.go` — `Register`/`Login` changes; four new handlers; `API` gains collaborators.
- `apps/back/main.go` — wire the mailer and the extra `Middleware`/`NewAPI` arguments.
- `apps/back/integration_test.go` — `CapturingMailer` test double, updated `authToken`, new test cases.
- `.env.example` — document `RESEND_API_KEY`, `EMAIL_FROM`.

Contracts:

- `packages/contracts/src/index.ts` — `User.email_verified`, `RegisterResponse`, `VerifyConfirmRequest`, `PasswordResetRequest`.

Mobile (`apps/mobile`):

- `apps/mobile/src/api/client.ts` — `register` stops calling `setSession`; add `requestVerifyCode`, `confirmVerifyCode`, `forgotPassword`, `resetPassword`.
- `apps/mobile/src/screens/LoginScreen.tsx` — mode state machine: `login | register | verify | forgot | reset`.
- `apps/mobile/src/i18n/locales/{en,es,la}.ts` — new `login.*` keys (both the object literal and the `Translations` interface in `en.ts`).

---

### Task 1: Schema migration

**Files:**
- Create: `libs/db/migrations/013_email_verification.sql`

**Interfaces:**
- Produces: columns `users.email_verified boolean`, `users.password_changed_at timestamptz`; table `auth_codes(id, user_id, purpose, code_hash, expires_at, consumed_at, attempts, created_at)`.

- [ ] **Step 1: Write the migration**

```sql
-- +goose Up
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS email_verified boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS password_changed_at timestamptz NOT NULL DEFAULT now();

CREATE TABLE IF NOT EXISTS auth_codes (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose       TEXT NOT NULL CHECK (purpose IN ('verify', 'reset')),
  code_hash     TEXT NOT NULL,
  expires_at    TIMESTAMPTZ NOT NULL,
  consumed_at   TIMESTAMPTZ,
  attempts      INT NOT NULL DEFAULT 0,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS auth_codes_user_purpose_idx
  ON auth_codes (user_id, purpose, created_at DESC);
```

- [ ] **Step 2: Apply it against the dev database and verify**

Run: `cd apps/back && go run . migrate`
Expected: prints `migrations applied` with no error. Then confirm the shape:

Run: `docker compose exec -T postgres psql -U saecula -d saecula -c '\d auth_codes'`
Expected: shows all 8 columns with the types above.

- [ ] **Step 3: Commit**

```bash
git add libs/db/migrations/013_email_verification.sql
git commit -m "feat(db): add auth_codes table and user verification columns"
```

---

### Task 2: sqlc queries

**Files:**
- Modify: `libs/db/queries/auth.sql`
- Modify (generated): `libs/db/gen/auth.sql.go`

**Interfaces:**
- Consumes: schema from Task 1.
- Produces (for Task 6/7 to call): `gen.Queries.CreateAuthCode`, `.ActiveAuthCode`, `.ConsumeAuthCode`, `.MarkEmailVerified`, `.UpdatePassword`, `.PasswordChangedAt`; `gen.CreateUserParams`/`GetUserByEmailRow` gain `EmailVerified`.

- [ ] **Step 1: Write the new queries**

Replace the contents of `libs/db/queries/auth.sql` with:

```sql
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

-- name: IncrementAuthCodeAttempts :exec
UPDATE auth_codes SET attempts = attempts + 1 WHERE id = $1;
```

Note: `GetUserByEmail` needs an extra return column, so `UserRepository.ByEmail` (Task 7) will also need `User.EmailVerified` populated from it.

- [ ] **Step 2: Regenerate**

Run: `cd libs/db && sqlc generate`
Expected: `libs/db/gen/auth.sql.go` is rewritten with the six new functions above, and `GetUserByEmailRow` gains an `EmailVerified bool` field.

- [ ] **Step 3: Confirm it builds**

Run: `cd apps/back && go build ./...`
Expected: fails at this point in `internal/auth/repository.go` (it still destructures the old `GetUserByEmailRow` shape without `EmailVerified` — that's fine, Task 7 fixes it). Confirm the *only* new error is inside `internal/auth`, not `libs/db`.

- [ ] **Step 4: Commit**

```bash
git add libs/db/queries/auth.sql libs/db/gen/auth.sql.go
git commit -m "feat(db): sqlc queries for auth codes and password/verification updates"
```

---

### Task 3: Config

**Files:**
- Modify: `apps/back/internal/config/config.go`
- Modify: `.env.example`

**Interfaces:**
- Produces: `Config.ResendAPIKey string`, `Config.EmailFrom string` — consumed by Task 4's wiring in `main.go`.

- [ ] **Step 1: Add the fields and loading**

In `apps/back/internal/config/config.go`, add to the `Config` struct (after the `JWTExpiration` block):

```go
	// Email (Resend). Empty ResendAPIKey means dev mode: the mailer logs
	// instead of sending, so verify/reset flows still work locally without a
	// real account. Both are required when APP_ENV=production.
	ResendAPIKey string
	EmailFrom    string
```

In `Load()`, alongside the existing `GeminiAPIKey` line:

```go
		ResendAPIKey: getEnv("RESEND_API_KEY", ""),
		EmailFrom:    getEnv("EMAIL_FROM", "Saecula <onboarding@saecula.app>"),
```

Then, in the same production-guard block that already checks `JWTSecret`:

```go
	if cfg.ResendAPIKey == "" && os.Getenv("APP_ENV") == "production" {
		return nil, fmt.Errorf("RESEND_API_KEY must be set in production")
	}
```

- [ ] **Step 2: Document the vars**

In `.env.example`, after the `JWT_SECRET` line, add:

```
# --- Email (Resend) ---
# Verification/reset codes are emailed through Resend. Unset in dev: codes
# are logged instead of sent (see internal/mailer). Required in production.
RESEND_API_KEY=
EMAIL_FROM=Saecula <onboarding@saecula.app>
```

- [ ] **Step 3: Build**

Run: `cd apps/back && go build ./internal/config/...`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add apps/back/internal/config/config.go .env.example
git commit -m "feat(config): add RESEND_API_KEY/EMAIL_FROM settings"
```

---

### Task 4: Mailer package

**Files:**
- Create: `apps/back/internal/mailer/mailer.go`
- Create: `apps/back/internal/mailer/resend.go`
- Create: `apps/back/internal/mailer/resend_test.go`

**Interfaces:**
- Produces: `mailer.Mailer` (interface), `mailer.NewLoggingMailer() *LoggingMailer`, `mailer.NewResendMailer(apiKey, from string) *ResendMailer` — consumed by Task 9's handler wiring and Task 9's integration test double.

- [ ] **Step 1: Write the interface + logging fallback**

`apps/back/internal/mailer/mailer.go`:

```go
// Package mailer sends transactional emails (verification/reset codes).
package mailer

import (
	"context"
	"log/slog"
)

// Mailer sends a plain-text or HTML email. Injected into internal/auth so
// handlers never talk to a concrete provider.
type Mailer interface {
	Send(ctx context.Context, to, subject, body string) error
}

// LoggingMailer is the dev fallback used when no provider is configured: it
// logs the email instead of sending it, so verify/reset flows still work
// locally without a real Resend account.
type LoggingMailer struct{}

func NewLoggingMailer() *LoggingMailer { return &LoggingMailer{} }

var _ Mailer = (*LoggingMailer)(nil)

func (m *LoggingMailer) Send(_ context.Context, to, subject, body string) error {
	slog.Info("mailer: no provider configured, logging email", "to", to, "subject", subject, "body", body)
	return nil
}
```

- [ ] **Step 2: Write the failing test for ResendMailer**

`apps/back/internal/mailer/resend_test.go`:

```go
package mailer

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestResendMailerSendsExpectedPayload(t *testing.T) {
	var gotAuth, gotBody string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotAuth = r.Header.Get("Authorization")
		var payload map[string]any
		_ = json.NewDecoder(r.Body).Decode(&payload)
		b, _ := json.Marshal(payload)
		gotBody = string(b)
		w.WriteHeader(http.StatusOK)
	}))
	defer srv.Close()

	m := NewResendMailer("test-key", "Saecula <noreply@saecula.app>")
	m.baseURL = srv.URL

	if err := m.Send(context.Background(), "user@example.com", "Your code", "123456"); err != nil {
		t.Fatalf("Send: %v", err)
	}
	if gotAuth != "Bearer test-key" {
		t.Errorf("Authorization header = %q, want Bearer test-key", gotAuth)
	}
	if gotBody == "" {
		t.Fatal("request body was empty")
	}
}

func TestResendMailerNonOKStatus(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusUnauthorized)
	}))
	defer srv.Close()

	m := NewResendMailer("bad-key", "Saecula <noreply@saecula.app>")
	m.baseURL = srv.URL

	if err := m.Send(context.Background(), "user@example.com", "Your code", "123456"); err == nil {
		t.Fatal("expected an error on non-2xx response")
	}
}
```

- [ ] **Step 3: Run it to confirm it fails**

Run: `cd apps/back && go test ./internal/mailer/... -run TestResendMailer -v`
Expected: FAIL (`NewResendMailer` undefined / package doesn't compile).

- [ ] **Step 4: Implement ResendMailer**

`apps/back/internal/mailer/resend.go`:

```go
package mailer

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
)

// ResendMailer sends email through Resend's REST API
// (https://resend.com/docs/api-reference/emails/send-email) with a plain
// net/http client — no SDK dependency for one POST call.
type ResendMailer struct {
	apiKey string
	from   string
	client *http.Client
	// baseURL is overridable for tests; defaults to Resend's real API.
	baseURL string
}

var _ Mailer = (*ResendMailer)(nil)

func NewResendMailer(apiKey, from string) *ResendMailer {
	return &ResendMailer{
		apiKey:  apiKey,
		from:    from,
		client:  &http.Client{},
		baseURL: "https://api.resend.com",
	}
}

func (m *ResendMailer) Send(ctx context.Context, to, subject, body string) error {
	payload, err := json.Marshal(map[string]any{
		"from":    m.from,
		"to":      []string{to},
		"subject": subject,
		"text":    body,
	})
	if err != nil {
		return fmt.Errorf("marshal resend payload: %w", err)
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, m.baseURL+"/emails", bytes.NewReader(payload))
	if err != nil {
		return fmt.Errorf("build resend request: %w", err)
	}
	req.Header.Set("Authorization", "Bearer "+m.apiKey)
	req.Header.Set("Content-Type", "application/json")

	resp, err := m.client.Do(req)
	if err != nil {
		return fmt.Errorf("resend request: %w", err)
	}
	defer func() { _ = resp.Body.Close() }()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return fmt.Errorf("resend: unexpected status %d", resp.StatusCode)
	}
	return nil
}
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `cd apps/back && go test ./internal/mailer/... -v`
Expected: PASS (both tests).

- [ ] **Step 6: Commit**

```bash
git add apps/back/internal/mailer
git commit -m "feat(mailer): add Resend-backed and logging Mailer implementations"
```

---

### Task 5: Code generation + hashing (pure logic)

**Files:**
- Create: `apps/back/internal/auth/codes.go`
- Create: `apps/back/internal/auth/codes_test.go`

**Interfaces:**
- Produces: `generateCode() (string, error)`, `hashCode(code string) string`, constants `codeTTL = 15 * time.Minute`, `codeResendCooldown = 60 * time.Second`, `maxCodeAttempts = 5` — consumed by Task 6 (`PostgresCodeRepository`) and Task 9 (handlers).

- [ ] **Step 1: Write the failing tests**

`apps/back/internal/auth/codes_test.go`:

```go
package auth

import "testing"

func TestGenerateCodeIsSixDigits(t *testing.T) {
	for i := 0; i < 50; i++ {
		code, err := generateCode()
		if err != nil {
			t.Fatalf("generateCode: %v", err)
		}
		if len(code) != 6 {
			t.Fatalf("code %q has length %d, want 6", code, len(code))
		}
		for _, r := range code {
			if r < '0' || r > '9' {
				t.Fatalf("code %q contains non-digit %q", code, r)
			}
		}
	}
}

func TestHashCodeIsDeterministicAndDistinct(t *testing.T) {
	if hashCode("123456") != hashCode("123456") {
		t.Fatal("hashCode must be deterministic")
	}
	if hashCode("123456") == hashCode("654321") {
		t.Fatal("different codes must hash differently")
	}
}
```

- [ ] **Step 2: Run to verify failure**

Run: `cd apps/back && go test ./internal/auth/... -run 'TestGenerateCode|TestHashCode' -v`
Expected: FAIL (undefined: generateCode / hashCode).

- [ ] **Step 3: Implement**

`apps/back/internal/auth/codes.go`:

```go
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
```

- [ ] **Step 4: Run to verify pass**

Run: `cd apps/back && go test ./internal/auth/... -run 'TestGenerateCode|TestHashCode' -v`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/back/internal/auth/codes.go apps/back/internal/auth/codes_test.go
git commit -m "feat(auth): add code generation, hashing, and CodeRepository interface"
```

---

### Task 6: Postgres CodeRepository

**Files:**
- Modify: `apps/back/internal/auth/codes.go` (add the Postgres implementation)

**Interfaces:**
- Consumes: `gen.Queries.CreateAuthCode/.ActiveAuthCode/.ConsumeAuthCode/.IncrementAuthCodeAttempts` (Task 2), `CodeRepository` (Task 5).
- Produces: `NewPostgresCodeRepository(pool *pgxpool.Pool) *PostgresCodeRepository`, errors `ErrNoActiveCode`, `ErrInvalidCode`, `ErrTooManyAttempts` — consumed by Task 9 (handlers) and this task's own integration coverage (folded into Task 9's integration tests per the DB-only-tested-via-integration_test.go convention already used by every other repository in this codebase).

- [ ] **Step 1: Append the Postgres implementation to `codes.go`**

```go
var (
	ErrNoActiveCode    = errors.New("no active code")
	ErrInvalidCode     = errors.New("invalid code")
	ErrTooManyAttempts = errors.New("too many attempts")
)

type PostgresCodeRepository struct {
	q *gen.Queries
}

var _ CodeRepository = (*PostgresCodeRepository)(nil)

func NewPostgresCodeRepository(pool *pgxpool.Pool) *PostgresCodeRepository {
	return &PostgresCodeRepository{q: gen.New(pool)}
}

func (r *PostgresCodeRepository) Create(ctx context.Context, userID string, purpose CodePurpose, code string) error {
	err := r.q.CreateAuthCode(ctx, gen.CreateAuthCodeParams{
		UserID:    userID,
		Purpose:   string(purpose),
		CodeHash:  hashCode(code),
		ExpiresAt: time.Now().Add(codeTTL),
	})
	if err != nil {
		return fmt.Errorf("insert auth code: %w", err)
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
		if incErr := r.q.IncrementAuthCodeAttempts(ctx, active.ID); incErr != nil {
			return fmt.Errorf("increment auth code attempts: %w", incErr)
		}
		return ErrInvalidCode
	}
	return nil
}
```

Add `"errors"`, `"github.com/jackc/pgx/v5"`, `"github.com/jackc/pgx/v5/pgxpool"`, and `"saecula/db/gen"` to `codes.go`'s imports (matching `repository.go`'s existing import style).

- [ ] **Step 2: Build**

Run: `cd apps/back && go build ./internal/auth/...`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add apps/back/internal/auth/codes.go
git commit -m "feat(auth): add Postgres-backed CodeRepository"
```

---

### Task 7: UserRepository extensions

**Files:**
- Modify: `apps/back/internal/auth/repository.go`

**Interfaces:**
- Consumes: `gen.Queries.MarkEmailVerified/.UpdatePassword/.PasswordChangedAt` (Task 2), updated `GetUserByEmailRow.EmailVerified` (Task 2).
- Produces: `User.EmailVerified bool`; `UserRepository.MarkEmailVerified(ctx, userID) error`, `.UpdatePassword(ctx, userID, passwordHash string) error`, `.PasswordChangedAt(ctx, userID) (time.Time, error)` — consumed by Task 8 (middleware) and Task 9 (handlers).

- [ ] **Step 1: Update the `User` struct and interface**

In `repository.go`, change:

```go
type User struct {
	ID           string
	Email        string
	PasswordHash string
}
```

to:

```go
type User struct {
	ID            string
	Email         string
	PasswordHash  string
	EmailVerified bool
}
```

and extend `UserRepository`:

```go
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
}
```

Add `"time"` to the imports.

- [ ] **Step 2: Update `ByEmail` and add the new methods**

Update `ByEmail`:

```go
func (r *PostgresUserRepository) ByEmail(ctx context.Context, email string) (*User, error) {
	row, err := r.q.GetUserByEmail(ctx, email)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrUserNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("select user: %w", err)
	}
	return &User{ID: row.ID, Email: email, PasswordHash: row.PasswordHash, EmailVerified: row.EmailVerified}, nil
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
```

- [ ] **Step 3: Build**

Run: `cd apps/back && go build ./internal/auth/...`
Expected: PASS. (`Create`'s `User{...}` literal doesn't set `EmailVerified` — fine, the zero value `false` is correct for a brand-new user.)

- [ ] **Step 4: Commit**

```bash
git add apps/back/internal/auth/repository.go
git commit -m "feat(auth): extend UserRepository with verification and password-change support"
```

---

### Task 8: Session revocation in middleware

**Files:**
- Modify: `apps/back/internal/auth/jwt.go`

**Interfaces:**
- Consumes: `UserRepository.PasswordChangedAt` (Task 7).
- Produces: `Middleware(validator TokenValidator, checker PasswordChangeChecker) func(http.Handler) http.Handler` — signature change consumed by Task 9's `main.go` wiring and `integration_test.go`.

- [ ] **Step 1: Add the interface and change `Middleware`'s signature**

```go
// PasswordChangeChecker looks up when a user's password last changed, so the
// middleware can reject tokens issued before that moment (password reset
// invalidates every outstanding session).
type PasswordChangeChecker interface {
	PasswordChangedAt(ctx context.Context, userID string) (time.Time, error)
}

func Middleware(validator TokenValidator, checker PasswordChangeChecker) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			header := r.Header.Get("Authorization")
			if header == "" {
				httpx.WriteError(w, http.StatusUnauthorized, "missing Authorization header")
				return
			}
			parts := strings.SplitN(header, " ", 2)
			if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") {
				httpx.WriteError(w, http.StatusUnauthorized, "Authorization header must be 'Bearer <token>'")
				return
			}

			claims, err := validator.Validate(parts[1])
			if err != nil {
				httpx.WriteError(w, http.StatusUnauthorized, "invalid or expired token")
				return
			}

			changedAt, err := checker.PasswordChangedAt(r.Context(), claims.Subject)
			if err != nil || claims.IssuedAt == nil || claims.IssuedAt.Time.Before(changedAt) {
				httpx.WriteError(w, http.StatusUnauthorized, "invalid or expired token")
				return
			}

			ctx := context.WithValue(r.Context(), ctxKeyUserID, claims.Subject)
			ctx = context.WithValue(ctx, ctxKeyEmail, claims.Email)
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}
```

(The lookup failing closed on any error — including a legitimately-never-changed password, since `password_changed_at` defaults to the row's `created_at`-adjacent `now()` set at migration/registration time and every token is issued strictly after that — matches this function's existing error handling style.)

- [ ] **Step 2: Build**

Run: `cd apps/back && go build ./internal/auth/...`
Expected: fails at every existing call site of `Middleware(tokens)` — expected until Task 9 updates them. Confirm the only errors are "not enough arguments" at those call sites.

- [ ] **Step 3: Commit**

```bash
git add apps/back/internal/auth/jwt.go
git commit -m "feat(auth): reject tokens issued before the account's last password change"
```

---

### Task 9: Handlers, wiring, and integration tests

This is the task that makes everything from Tasks 1–8 actually reachable over HTTP, so it carries the bulk of the test coverage.

**Files:**
- Modify: `apps/back/internal/auth/handlers.go`
- Modify: `apps/back/main.go`
- Modify: `apps/back/integration_test.go`

**Interfaces:**
- Consumes: everything produced by Tasks 1–8.
- Produces: `auth.NewAPI(users, tokens, codes, mail Mailer) *API`; endpoints `POST /auth/verify/request`, `POST /auth/verify/confirm`, `POST /auth/password/forgot`, `POST /auth/password/reset`; changed responses for `POST /auth/register` (no token) and `POST /auth/login` (403 when unverified) — consumed by Task 10 (contracts) and Task 11 (mobile client).

- [ ] **Step 1: Rewrite `handlers.go`**

```go
package auth

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"net/mail"
	"time"

	"github.com/go-chi/chi/v5"
	"golang.org/x/crypto/bcrypt"

	"saecula/back/internal/httpx"
	"saecula/back/internal/mailer"
)

// API serves /auth. All collaborators are injected as interfaces, so
// storage, token strategy, and mail delivery are swappable.
type API struct {
	users  UserRepository
	tokens TokenIssuer
	codes  CodeRepository
	mail   mailer.Mailer
}

func NewAPI(users UserRepository, tokens TokenIssuer, codes CodeRepository, mail mailer.Mailer) *API {
	return &API{users: users, tokens: tokens, codes: codes, mail: mail}
}

func (a *API) Pattern() string { return "/auth" }

func (a *API) Routes() chi.Router {
	r := chi.NewRouter()
	r.Post("/register", a.Register)
	r.Post("/login", a.Login)
	r.Post("/verify/request", a.VerifyRequest)
	r.Post("/verify/confirm", a.VerifyConfirm)
	r.Post("/password/forgot", a.PasswordForgot)
	r.Post("/password/reset", a.PasswordReset)
	return r
}

type credentialsRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

type emailRequest struct {
	Email string `json:"email"`
}

type verifyConfirmRequest struct {
	Email string `json:"email"`
	Code  string `json:"code"`
}

type passwordResetRequest struct {
	Email       string `json:"email"`
	Code        string `json:"code"`
	NewPassword string `json:"new_password"`
}

type authResponse struct {
	Token     string    `json:"token"`
	ExpiresAt time.Time `json:"expires_at"`
	User      userDTO   `json:"user"`
}

type registerResponse struct {
	User userDTO `json:"user"`
}

type userDTO struct {
	ID            string `json:"id"`
	Email         string `json:"email"`
	EmailVerified bool   `json:"email_verified"`
}

func (a *API) Register(w http.ResponseWriter, r *http.Request) {
	var req credentialsRequest
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}
	if _, err := mail.ParseAddress(req.Email); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "invalid email address")
		return
	}
	if len(req.Password) < 8 {
		httpx.WriteError(w, http.StatusBadRequest, "password must be at least 8 characters")
		return
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
	if err != nil {
		slog.Error("bcrypt hash", "error", err)
		httpx.WriteError(w, http.StatusInternalServerError, "internal error")
		return
	}

	user, err := a.users.Create(r.Context(), req.Email, string(hash))
	if errors.Is(err, ErrEmailTaken) {
		httpx.WriteError(w, http.StatusConflict, "email already registered")
		return
	}
	if err != nil {
		slog.Error("create user", "error", err)
		httpx.WriteError(w, http.StatusInternalServerError, "internal error")
		return
	}

	if err := a.sendCode(r.Context(), user, CodePurposeVerify, "Verify your email"); err != nil {
		slog.Error("send verify code", "error", err)
		httpx.WriteError(w, http.StatusInternalServerError, "internal error")
		return
	}

	httpx.WriteJSON(w, http.StatusCreated, registerResponse{User: toUserDTO(user)})
}

func (a *API) Login(w http.ResponseWriter, r *http.Request) {
	var req credentialsRequest
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}

	user, err := a.users.ByEmail(r.Context(), req.Email)
	if errors.Is(err, ErrUserNotFound) {
		// Same response as a bad password: don't leak which emails exist.
		httpx.WriteError(w, http.StatusUnauthorized, "invalid credentials")
		return
	}
	if err != nil {
		slog.Error("lookup user", "error", err)
		httpx.WriteError(w, http.StatusInternalServerError, "internal error")
		return
	}

	if bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(req.Password)) != nil {
		httpx.WriteError(w, http.StatusUnauthorized, "invalid credentials")
		return
	}

	if !user.EmailVerified {
		httpx.WriteError(w, http.StatusForbidden, "email not verified")
		return
	}

	a.respondWithToken(w, user, http.StatusOK)
}

func (a *API) VerifyRequest(w http.ResponseWriter, r *http.Request) {
	var req emailRequest
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}

	user, err := a.users.ByEmail(r.Context(), req.Email)
	if err != nil {
		// Unknown email: respond exactly like success, no enumeration.
		httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"})
		return
	}
	if user.EmailVerified {
		httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"})
		return
	}

	if a.onCooldown(r.Context(), user.ID, CodePurposeVerify) {
		httpx.WriteError(w, http.StatusTooManyRequests, "please wait before requesting another code")
		return
	}

	if err := a.sendCode(r.Context(), user, CodePurposeVerify, "Verify your email"); err != nil {
		slog.Error("send verify code", "error", err)
		httpx.WriteError(w, http.StatusInternalServerError, "internal error")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func (a *API) VerifyConfirm(w http.ResponseWriter, r *http.Request) {
	var req verifyConfirmRequest
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}

	user, err := a.users.ByEmail(r.Context(), req.Email)
	if err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "invalid or expired code")
		return
	}

	if err := a.codes.Consume(r.Context(), user.ID, CodePurposeVerify, req.Code); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "invalid or expired code")
		return
	}

	if err := a.users.MarkEmailVerified(r.Context(), user.ID); err != nil {
		slog.Error("mark email verified", "error", err)
		httpx.WriteError(w, http.StatusInternalServerError, "internal error")
		return
	}
	user.EmailVerified = true

	a.respondWithToken(w, user, http.StatusOK)
}

func (a *API) PasswordForgot(w http.ResponseWriter, r *http.Request) {
	var req emailRequest
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}

	user, err := a.users.ByEmail(r.Context(), req.Email)
	if err != nil {
		httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"})
		return
	}

	if a.onCooldown(r.Context(), user.ID, CodePurposeReset) {
		httpx.WriteError(w, http.StatusTooManyRequests, "please wait before requesting another code")
		return
	}

	if err := a.sendCode(r.Context(), user, CodePurposeReset, "Reset your password"); err != nil {
		slog.Error("send reset code", "error", err)
		httpx.WriteError(w, http.StatusInternalServerError, "internal error")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func (a *API) PasswordReset(w http.ResponseWriter, r *http.Request) {
	var req passwordResetRequest
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}
	if len(req.NewPassword) < 8 {
		httpx.WriteError(w, http.StatusBadRequest, "password must be at least 8 characters")
		return
	}

	user, err := a.users.ByEmail(r.Context(), req.Email)
	if err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "invalid or expired code")
		return
	}

	if err := a.codes.Consume(r.Context(), user.ID, CodePurposeReset, req.Code); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "invalid or expired code")
		return
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(req.NewPassword), bcrypt.DefaultCost)
	if err != nil {
		slog.Error("bcrypt hash", "error", err)
		httpx.WriteError(w, http.StatusInternalServerError, "internal error")
		return
	}
	if err := a.users.UpdatePassword(r.Context(), user.ID, string(hash)); err != nil {
		slog.Error("update password", "error", err)
		httpx.WriteError(w, http.StatusInternalServerError, "internal error")
		return
	}

	httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

// sendCode generates a fresh code, persists it, and emails it.
func (a *API) sendCode(ctx context.Context, user *User, purpose CodePurpose, subject string) error {
	code, err := generateCode()
	if err != nil {
		return err
	}
	if err := a.codes.Create(ctx, user.ID, purpose, code); err != nil {
		return err
	}
	return a.mail.Send(ctx, user.Email, subject, "Your Saecula code: "+code)
}

// onCooldown reports whether the most recent code for userID/purpose was
// created within the resend cooldown window. A user with no active code
// (e.g. already consumed) is never on cooldown.
func (a *API) onCooldown(ctx context.Context, userID string, purpose CodePurpose) bool {
	active, err := a.codes.Active(ctx, userID, purpose)
	if err != nil {
		return false
	}
	return time.Since(active.CreatedAt) < codeResendCooldown
}

func (a *API) respondWithToken(w http.ResponseWriter, user *User, status int) {
	token, expiresAt, err := a.tokens.Issue(user.ID, user.Email)
	if err != nil {
		slog.Error("issue token", "error", err)
		httpx.WriteError(w, http.StatusInternalServerError, "internal error")
		return
	}
	httpx.WriteJSON(w, status, authResponse{
		Token:     token,
		ExpiresAt: expiresAt,
		User:      toUserDTO(user),
	})
}

func toUserDTO(user *User) userDTO {
	return userDTO{ID: user.ID, Email: user.Email, EmailVerified: user.EmailVerified}
}
```

- [ ] **Step 2: Wire `main.go`**

In `apps/back/main.go`, near the existing chat-model gating block, construct the mailer:

```go
	var mail mailer.Mailer
	if cfg.ResendAPIKey == "" {
		mail = mailer.NewLoggingMailer()
		slog.Warn("no RESEND_API_KEY: verification/reset emails are logged, not sent")
	} else {
		mail = mailer.NewResendMailer(cfg.ResendAPIKey, cfg.EmailFrom)
	}
```

Update the auth construction:

```go
	authAPI := auth.NewAPI(userRepo, tokens, auth.NewPostgresCodeRepository(pool), mail)
```

Update the middleware wiring:

```go
		AuthMiddleware: auth.Middleware(tokens, userRepo),
```

(`userRepo` already satisfies `PasswordChangeChecker` via `PasswordChangedAt` from Task 7 — no new type needed.)

Add `"saecula/back/internal/mailer"` to the imports.

- [ ] **Step 3: Build**

Run: `cd apps/back && go build ./...`
Expected: PASS, no remaining errors anywhere in the module.

- [ ] **Step 4: Update `integration_test.go`**

Add a capturing mailer test double and rewire `TestMain`:

```go
// CapturingMailer is a test double: it records the last email sent to each
// address so tests can recover the plaintext code (never persisted anywhere
// — only its hash is stored).
type CapturingMailer struct {
	mu   sync.Mutex
	last map[string]string // email -> body
}

func newCapturingMailer() *CapturingMailer {
	return &CapturingMailer{last: map[string]string{}}
}

func (m *CapturingMailer) Send(_ context.Context, to, _ string, body string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.last[to] = body
	return nil
}

func (m *CapturingMailer) codeFor(t *testing.T, email string) string {
	t.Helper()
	m.mu.Lock()
	body, ok := m.last[email]
	m.mu.Unlock()
	if !ok {
		t.Fatalf("no email captured for %s", email)
	}
	match := codeRegexp.FindStringSubmatch(body)
	if match == nil {
		t.Fatalf("no 6-digit code found in captured body: %q", body)
	}
	return match[1]
}

var codeRegexp = regexp.MustCompile(`\b(\d{6})\b`)
```

Add `"regexp"` and `"sync"` to the imports. Declare `var testMailer = newCapturingMailer()` next to `var testServer *httptest.Server`.

In `TestMain`, replace:

```go
	authAPI := auth.NewAPI(userRepo, tokens)
```

with:

```go
	authAPI := auth.NewAPI(userRepo, tokens, auth.NewPostgresCodeRepository(pool), testMailer)
```

and:

```go
		AuthMiddleware: auth.Middleware(tokens),
```

with:

```go
		AuthMiddleware: auth.Middleware(tokens, userRepo),
```

- [ ] **Step 5: Update `authToken` and `authResponse`/add `registerResponse`**

Replace the `authResponse` struct and `authToken` helper:

```go
type authResponse struct {
	Token string `json:"token"`
	User  struct {
		ID            string `json:"id"`
		Email         string `json:"email"`
		EmailVerified bool   `json:"email_verified"`
	} `json:"user"`
}

type registerResponse struct {
	User struct {
		ID    string `json:"id"`
		Email string `json:"email"`
	} `json:"user"`
}

// authToken registers a throwaway user, verifies it via the captured email
// code, and returns a Bearer token for the protected endpoints. A fresh
// email keeps re-runs green against a persistent database.
func authToken(t *testing.T) string {
	t.Helper()
	email := fmt.Sprintf("itest-%d@example.com", time.Now().UnixNano())
	resp, raw := do(t, http.MethodPost, "/auth/register", map[string]string{
		"email": email, "password": "correct-horse",
	}, "")
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("authToken register = %d (%s)", resp.StatusCode, raw)
	}

	code := testMailer.codeFor(t, email)
	resp, raw = do(t, http.MethodPost, "/auth/verify/confirm", map[string]string{
		"email": email, "code": code,
	}, "")
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("authToken verify/confirm = %d (%s)", resp.StatusCode, raw)
	}
	confirmed := decode[authResponse](t, raw)
	if confirmed.Token == "" {
		t.Fatalf("authToken got empty token: %+v", confirmed)
	}
	return confirmed.Token
}
```

- [ ] **Step 6: Rewrite `TestAuthRegisterLogin` and add new cases**

Replace `TestAuthRegisterLogin` with:

```go
func TestAuthRegisterVerifyLogin(t *testing.T) {
	email := fmt.Sprintf("itest-%d@example.com", time.Now().UnixNano())

	// Register succeeds but returns no token — the account is unverified.
	resp, raw := do(t, http.MethodPost, "/auth/register", map[string]string{
		"email": email, "password": "correct-horse",
	}, "")
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("register = %d, want 201 (%s)", resp.StatusCode, raw)
	}
	created := decode[registerResponse](t, raw)
	if created.User.ID == "" || created.User.Email != email {
		t.Fatalf("register payload malformed: %+v", created)
	}

	// Duplicate email conflicts.
	resp, raw = do(t, http.MethodPost, "/auth/register", map[string]string{
		"email": email, "password": "correct-horse",
	}, "")
	if resp.StatusCode != http.StatusConflict {
		t.Fatalf("duplicate register = %d, want 409 (%s)", resp.StatusCode, raw)
	}

	// Login before verifying is blocked.
	resp, raw = do(t, http.MethodPost, "/auth/login", map[string]string{
		"email": email, "password": "correct-horse",
	}, "")
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("login before verify = %d, want 403 (%s)", resp.StatusCode, raw)
	}

	// Confirming the emailed code verifies and logs in.
	code := testMailer.codeFor(t, email)
	resp, raw = do(t, http.MethodPost, "/auth/verify/confirm", map[string]string{
		"email": email, "code": code,
	}, "")
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("verify/confirm = %d, want 200 (%s)", resp.StatusCode, raw)
	}
	confirmed := decode[authResponse](t, raw)
	if confirmed.Token == "" || !confirmed.User.EmailVerified {
		t.Fatalf("verify/confirm payload malformed: %+v", confirmed)
	}

	// A wrong code is rejected without leaking why.
	resp, raw = do(t, http.MethodPost, "/auth/verify/confirm", map[string]string{
		"email": email, "code": "000000",
	}, "")
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("wrong code = %d, want 400 (%s)", resp.StatusCode, raw)
	}

	// Login now works.
	resp, raw = do(t, http.MethodPost, "/auth/login", map[string]string{
		"email": email, "password": "correct-horse",
	}, "")
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("login = %d, want 200 (%s)", resp.StatusCode, raw)
	}
	logged := decode[authResponse](t, raw)
	if logged.Token == "" {
		t.Fatalf("login returned no token: %+v", logged)
	}

	// Wrong password is rejected without leaking that the email exists.
	resp, raw = do(t, http.MethodPost, "/auth/login", map[string]string{
		"email": email, "password": "wrong-password",
	}, "")
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("bad login = %d, want 401 (%s)", resp.StatusCode, raw)
	}

	// Malformed input is rejected up front.
	for _, tc := range []struct {
		name string
		body any
	}{
		{"short password", map[string]string{"email": email, "password": "short"}},
		{"bad email", map[string]string{"email": "not-an-email", "password": "long-enough-pass"}},
		{"invalid json", "{not json"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			resp, raw := do(t, http.MethodPost, "/auth/register", tc.body, "")
			if resp.StatusCode != http.StatusBadRequest {
				t.Fatalf("register %s = %d, want 400 (%s)", tc.name, resp.StatusCode, raw)
			}
		})
	}
}

func TestPasswordResetInvalidatesOldTokens(t *testing.T) {
	email := fmt.Sprintf("itest-%d@example.com", time.Now().UnixNano())
	do(t, http.MethodPost, "/auth/register", map[string]string{"email": email, "password": "correct-horse"}, "")
	code := testMailer.codeFor(t, email)
	resp, raw := do(t, http.MethodPost, "/auth/verify/confirm", map[string]string{"email": email, "code": code}, "")
	oldToken := decode[authResponse](t, raw).Token

	resp, raw = do(t, http.MethodPost, "/auth/password/forgot", map[string]string{"email": email}, "")
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("password/forgot = %d, want 200 (%s)", resp.StatusCode, raw)
	}
	resetCode := testMailer.codeFor(t, email)

	resp, raw = do(t, http.MethodPost, "/auth/password/reset", map[string]string{
		"email": email, "code": resetCode, "new_password": "new-correct-horse",
	}, "")
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("password/reset = %d, want 200 (%s)", resp.StatusCode, raw)
	}

	// The pre-reset token is now rejected by any protected endpoint.
	resp, _ = do(t, http.MethodGet, "/api/timeline?start_year=0&end_year=100", nil, oldToken)
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("old token after reset = %d, want 401", resp.StatusCode)
	}

	// Old password no longer works; new one does.
	resp, _ = do(t, http.MethodPost, "/auth/login", map[string]string{"email": email, "password": "correct-horse"}, "")
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("login with old password = %d, want 401", resp.StatusCode)
	}
	resp, raw = do(t, http.MethodPost, "/auth/login", map[string]string{"email": email, "password": "new-correct-horse"}, "")
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("login with new password = %d, want 200 (%s)", resp.StatusCode, raw)
	}
}

func TestVerifyRequestCooldown(t *testing.T) {
	email := fmt.Sprintf("itest-%d@example.com", time.Now().UnixNano())
	do(t, http.MethodPost, "/auth/register", map[string]string{"email": email, "password": "correct-horse"}, "")

	resp, raw := do(t, http.MethodPost, "/auth/verify/request", map[string]string{"email": email}, "")
	if resp.StatusCode != http.StatusTooManyRequests {
		t.Fatalf("immediate resend = %d, want 429 (%s)", resp.StatusCode, raw)
	}

	// An unknown email is still a generic 200 (no enumeration).
	resp, raw = do(t, http.MethodPost, "/auth/verify/request", map[string]string{"email": "nobody@example.com"}, "")
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("verify/request unknown email = %d, want 200 (%s)", resp.StatusCode, raw)
	}
}
```

- [ ] **Step 7: Run the integration suite**

Run: `docker compose up -d && cd apps/back && go test . -run 'TestAuth|TestPasswordReset|TestVerifyRequest|TestProtectedRequiresToken|TestHealth' -v`
Expected: all PASS. If Postgres/Neo4j aren't reachable the suite skips (exit 0) rather than failing — confirm you see real PASS lines, not a skip message, before trusting this step.

- [ ] **Step 8: Run the full backend test suite**

Run: `cd apps/back && go test ./... -v`
Expected: PASS across every package (auth, mailer, and every existing module untouched by this plan).

- [ ] **Step 9: Commit**

```bash
git add apps/back/internal/auth/handlers.go apps/back/main.go apps/back/integration_test.go
git commit -m "feat(auth): wire verify/reset endpoints, mandatory verification, session revocation"
```

---

### Task 10: Contracts

**Files:**
- Modify: `packages/contracts/src/index.ts`

**Interfaces:**
- Produces: `User.email_verified`, `RegisterResponse`, `VerifyConfirmRequest`, `PasswordResetRequest` — consumed by Task 11 (mobile client).

- [ ] **Step 1: Update `User` and add the new request/response types**

In `packages/contracts/src/index.ts`, change:

```ts
export interface User {
  id: string;
  email: string;
}
```

to:

```ts
export interface User {
  id: string;
  email: string;
  email_verified: boolean;
}
```

and add, near `AuthResponse`:

```ts
export interface RegisterResponse {
  user: User;
}

export interface VerifyConfirmRequest {
  email: string;
  code: string;
}

export interface PasswordResetRequest {
  email: string;
  code: string;
  new_password: string;
}
```

- [ ] **Step 2: Type-check**

Run: `cd packages/contracts && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add packages/contracts/src/index.ts
git commit -m "feat(contracts): add verification/reset types, email_verified on User"
```

---

### Task 11: Mobile client + LoginScreen flow

**Files:**
- Modify: `apps/mobile/src/api/client.ts`
- Modify: `apps/mobile/src/screens/LoginScreen.tsx`
- Modify: `apps/mobile/src/i18n/locales/en.ts`, `es.ts`, `la.ts`

**Interfaces:**
- Consumes: Task 10's contract types; existing `useAuthStore.setSession` (unchanged shape).
- Produces: `register`, `requestVerifyCode`, `confirmVerifyCode`, `forgotPassword`, `resetPassword` in `client.ts`.

- [ ] **Step 1: Update `client.ts`**

Replace the `register` function and add the four new wrappers, right after the existing `login`:

```ts
export async function register(email: string, password: string): Promise<RegisterResponse> {
  const { data } = await api.post<RegisterResponse>('/auth/register', { email, password });
  return data;
}

export async function login(email: string, password: string): Promise<AuthResponse> {
  const { data } = await api.post<AuthResponse>('/auth/login', { email, password });
  useAuthStore.getState().setSession(data.token, data.expires_at, data.user);
  return data;
}

export async function requestVerifyCode(email: string): Promise<void> {
  await api.post('/auth/verify/request', { email });
}

export async function confirmVerifyCode(email: string, code: string): Promise<AuthResponse> {
  const { data } = await api.post<AuthResponse>('/auth/verify/confirm', { email, code });
  useAuthStore.getState().setSession(data.token, data.expires_at, data.user);
  return data;
}

export async function forgotPassword(email: string): Promise<void> {
  await api.post('/auth/password/forgot', { email });
}

export async function resetPassword(email: string, code: string, newPassword: string): Promise<void> {
  await api.post('/auth/password/reset', { email, code, new_password: newPassword });
}
```

Add `RegisterResponse` to the existing `import type { ... } from '@/types/api'` block.

- [ ] **Step 2: Add the i18n keys**

In `apps/mobile/src/i18n/locales/en.ts`, in the object literal's `login` block (around line 161), replace it with:

```ts
  login: {
    email: 'Email',
    password: 'Password',
    signIn: 'Sign in',
    createAccount: 'Create account',
    haveAccount: 'Already have an account? Sign in',
    noAccount: "Don't have an account? Register",
    connectionFailed: 'Connection failed',
    forgotPassword: 'Forgot password?',
    verifyTitle: 'Verify your email',
    verifySubtitle: 'Enter the 6-digit code we just emailed you.',
    codePlaceholder: 'Verification code',
    confirmCode: 'Confirm',
    resendCode: 'Resend code',
    invalidCode: 'Invalid or expired code',
    emailNotVerified: 'Please verify your email to continue',
    forgotTitle: 'Reset your password',
    forgotSubtitle: 'Enter your email and we will send you a code.',
    sendResetCode: 'Send code',
    resetSubtitle: 'Enter the code and your new password.',
    newPassword: 'New password',
    resetPassword: 'Reset password',
    backToLogin: 'Back to sign in',
  },
```

and, in the same file's `export interface Translations` block (around line 436), replace the `login` type block with:

```ts
  login: {
    email: string;
    password: string;
    signIn: string;
    createAccount: string;
    haveAccount: string;
    noAccount: string;
    connectionFailed: string;
    forgotPassword: string;
    verifyTitle: string;
    verifySubtitle: string;
    codePlaceholder: string;
    confirmCode: string;
    resendCode: string;
    invalidCode: string;
    emailNotVerified: string;
    forgotTitle: string;
    forgotSubtitle: string;
    sendResetCode: string;
    resetSubtitle: string;
    newPassword: string;
    resetPassword: string;
    backToLogin: string;
  };
```

In `apps/mobile/src/i18n/locales/es.ts`, replace its `login` object (around line 161) with:

```ts
  login: {
    email: 'Email',
    password: 'Contraseña',
    signIn: 'Entrar',
    createAccount: 'Crear cuenta',
    haveAccount: '¿Ya tienes cuenta? Entra',
    noAccount: '¿No tienes cuenta? Regístrate',
    connectionFailed: 'Fallo de conexión',
    forgotPassword: '¿Olvidaste tu contraseña?',
    verifyTitle: 'Verifica tu email',
    verifySubtitle: 'Introduce el código de 6 dígitos que te enviamos.',
    codePlaceholder: 'Código de verificación',
    confirmCode: 'Confirmar',
    resendCode: 'Reenviar código',
    invalidCode: 'Código inválido o caducado',
    emailNotVerified: 'Verifica tu email para continuar',
    forgotTitle: 'Restablece tu contraseña',
    forgotSubtitle: 'Introduce tu email y te enviaremos un código.',
    sendResetCode: 'Enviar código',
    resetSubtitle: 'Introduce el código y tu nueva contraseña.',
    newPassword: 'Nueva contraseña',
    resetPassword: 'Restablecer contraseña',
    backToLogin: 'Volver a iniciar sesión',
  },
```

In `apps/mobile/src/i18n/locales/la.ts`, replace its `login` object (around line 162) with:

```ts
  login: {
    email: 'Email',
    password: 'Tessera',
    signIn: 'Ingredi',
    createAccount: 'Rationem crea',
    haveAccount: 'Rationem iam habes? Ingredere',
    noAccount: 'Rationem non habes? Inscribere',
    connectionFailed: 'Conexio defecit',
    forgotPassword: 'Tesseram oblitus es?',
    verifyTitle: 'Confirma epistulam tuam',
    verifySubtitle: 'Codicem sex numerorum modo missum insere.',
    codePlaceholder: 'Codex confirmationis',
    confirmCode: 'Confirma',
    resendCode: 'Codicem iterum mitte',
    invalidCode: 'Codex invalidus vel expiratus',
    emailNotVerified: 'Epistulam confirma ut pergas',
    forgotTitle: 'Tesseram restitue',
    forgotSubtitle: 'Epistulam insere et codicem mittemus.',
    sendResetCode: 'Codicem mitte',
    resetSubtitle: 'Codicem et novam tesseram insere.',
    newPassword: 'Nova tessera',
    resetPassword: 'Tesseram restitue',
    backToLogin: 'Ad ingressum redi',
  },
```

- [ ] **Step 3: Type-check the mobile app**

Run: `cd apps/mobile && npx tsc --noEmit`
Expected: PASS (this catches any locale-file shape mismatch immediately, since `es`/`la` are typed as `typeof en`).

- [ ] **Step 4: Rewrite `LoginScreen.tsx`'s flow**

Replace the whole file with:

```tsx
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform } from 'react-native';
import { Button, Input, Spinner, Text, YStack } from 'tamagui';

import {
  confirmVerifyCode,
  forgotPassword,
  login,
  register,
  requestVerifyCode,
  resetPassword,
} from '@/api/client';
import { useAppTheme } from '@/store/themeStore';
import { serif } from '@/theme/colors';

type Mode = 'login' | 'register' | 'verify' | 'forgot' | 'reset';

function errorMessage(e: unknown, fallback: string): string {
  return (e as { response?: { data?: { error?: string } } })?.response?.data?.error ?? fallback;
}

export function LoginScreen() {
  const { t } = useTranslation();
  const c = useAppTheme();
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const withLoading = async (fn: () => Promise<void>) => {
    setLoading(true);
    setError(null);
    try {
      await fn();
    } finally {
      setLoading(false);
    }
  };

  const submitLoginOrRegister = () =>
    withLoading(async () => {
      try {
        if (mode === 'register') {
          await register(email.trim(), password);
          setMode('verify');
        } else {
          await login(email.trim(), password);
          // Success: authStore now holds the session and App.tsx re-renders.
        }
      } catch (e: unknown) {
        const status = (e as { response?: { status?: number } })?.response?.status;
        if (mode === 'login' && status === 403) {
          setMode('verify');
          return;
        }
        setError(errorMessage(e, t('login.connectionFailed')));
      }
    });

  const submitVerify = () =>
    withLoading(async () => {
      try {
        await confirmVerifyCode(email.trim(), code.trim());
        // Success: authStore now holds the session and App.tsx re-renders.
      } catch (e: unknown) {
        setError(errorMessage(e, t('login.invalidCode')));
      }
    });

  const resend = () =>
    withLoading(async () => {
      try {
        await requestVerifyCode(email.trim());
      } catch (e: unknown) {
        setError(errorMessage(e, t('login.connectionFailed')));
      }
    });

  const submitForgot = () =>
    withLoading(async () => {
      try {
        await forgotPassword(email.trim());
        setMode('reset');
      } catch (e: unknown) {
        setError(errorMessage(e, t('login.connectionFailed')));
      }
    });

  const submitReset = () =>
    withLoading(async () => {
      try {
        await resetPassword(email.trim(), code.trim(), newPassword);
        setMode('login');
        setPassword('');
        setCode('');
        setNewPassword('');
      } catch (e: unknown) {
        setError(errorMessage(e, t('login.invalidCode')));
      }
    });

  const inputProps = {
    placeholderTextColor: c.muted as never,
    size: '$4' as const,
    bg: c.bgElevated,
    borderColor: c.border,
    color: c.strong,
    focusStyle: { borderColor: c.accent },
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: c.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <YStack flex={1} justify="center" gap="$3" p="$5" bg={c.bg}>
        <Text self="center" color={c.accent} fontFamily={serif} fontSize={40} letterSpacing={6}>
          SAECULA
        </Text>
        <Text self="center" color={c.muted} mb="$4">
          {t('common.tagline')}
        </Text>

        {(mode === 'login' || mode === 'register') && (
          <>
            <Input
              testID="login-email"
              placeholder={t('login.email')}
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
              {...inputProps}
            />
            <Input
              testID="login-password"
              placeholder={t('login.password')}
              secureTextEntry
              value={password}
              onChangeText={setPassword}
              {...inputProps}
            />
          </>
        )}

        {mode === 'verify' && (
          <>
            <Text color={c.muted}>{t('login.verifyTitle')}</Text>
            <Text color={c.muted}>{t('login.verifySubtitle')}</Text>
            <Input
              testID="verify-code"
              placeholder={t('login.codePlaceholder')}
              keyboardType="number-pad"
              value={code}
              onChangeText={setCode}
              {...inputProps}
            />
          </>
        )}

        {mode === 'forgot' && (
          <>
            <Text color={c.muted}>{t('login.forgotTitle')}</Text>
            <Text color={c.muted}>{t('login.forgotSubtitle')}</Text>
            <Input
              testID="forgot-email"
              placeholder={t('login.email')}
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
              {...inputProps}
            />
          </>
        )}

        {mode === 'reset' && (
          <>
            <Text color={c.muted}>{t('login.resetSubtitle')}</Text>
            <Input
              testID="reset-code"
              placeholder={t('login.codePlaceholder')}
              keyboardType="number-pad"
              value={code}
              onChangeText={setCode}
              {...inputProps}
            />
            <Input
              testID="reset-new-password"
              placeholder={t('login.newPassword')}
              secureTextEntry
              value={newPassword}
              onChangeText={setNewPassword}
              {...inputProps}
            />
          </>
        )}

        {error && (
          <Text color={c.error} self="center">
            {error}
          </Text>
        )}

        <Button
          testID="login-submit"
          size="$4"
          bg={c.accent}
          color={c.bg}
          fontWeight="700"
          onPress={
            mode === 'login' || mode === 'register'
              ? submitLoginOrRegister
              : mode === 'verify'
                ? submitVerify
                : mode === 'forgot'
                  ? submitForgot
                  : submitReset
          }
          disabled={loading}
          icon={loading ? <Spinner color={c.bg} /> : undefined}
          pressStyle={{ bg: c.accentDim }}
        >
          {mode === 'register'
            ? t('login.createAccount')
            : mode === 'login'
              ? t('login.signIn')
              : mode === 'verify'
                ? t('login.confirmCode')
                : mode === 'forgot'
                  ? t('login.sendResetCode')
                  : t('login.resetPassword')}
        </Button>

        {mode === 'verify' && (
          <Button chromeless size="$3" onPress={resend} disabled={loading}>
            <Text color={c.muted}>{t('login.resendCode')}</Text>
          </Button>
        )}

        {(mode === 'login' || mode === 'register') && (
          <>
            <Button chromeless size="$3" onPress={() => setMode(mode === 'register' ? 'login' : 'register')}>
              <Text color={c.muted}>
                {mode === 'register' ? t('login.haveAccount') : t('login.noAccount')}
              </Text>
            </Button>
            {mode === 'login' && (
              <Button chromeless size="$3" onPress={() => setMode('forgot')}>
                <Text color={c.muted}>{t('login.forgotPassword')}</Text>
              </Button>
            )}
          </>
        )}

        {(mode === 'verify' || mode === 'forgot' || mode === 'reset') && (
          <Button chromeless size="$3" onPress={() => setMode('login')}>
            <Text color={c.muted}>{t('login.backToLogin')}</Text>
          </Button>
        )}
      </YStack>
    </KeyboardAvoidingView>
  );
}
```

- [ ] **Step 5: Type-check again**

Run: `cd apps/mobile && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 6: Manual verification in the running app**

With the backend running locally (`docker compose up -d`, `cd apps/back && go run . migrate && go run .`) and no `RESEND_API_KEY` set (dev logging mailer), run `cd apps/mobile && npx expo start` and, watching the backend's log output for the logged code:

1. Register a new account → land on the verify screen.
2. Enter a wrong code → see the invalid-code error, still on the verify screen.
3. Copy the logged code, confirm it → app enters `RootTabs` (main app).
4. Log out (or reinstall/clear storage), try logging in with that same account → succeeds directly (already verified).
5. Register a second account, close/reopen without verifying, then try to log in → 403 routes back to the verify screen; tap resend, confirm with the new logged code → succeeds.
6. From the login screen, tap "Forgot password?" → enter the email → land on reset screen with a logged reset code → enter it + a new password → land back on login → log in with the new password.

Expected: every step behaves as described above; no console errors beyond the intentional wrong-code case.

- [ ] **Step 7: Commit**

```bash
git add apps/mobile/src/api/client.ts apps/mobile/src/screens/LoginScreen.tsx apps/mobile/src/i18n/locales
git commit -m "feat(mobile): verify/forgot/reset flow in LoginScreen"
```

---

## Spec Coverage Check

- Email provider (Resend) → Task 4.
- 6-digit code, 15 min TTL, 60s cooldown, 5 attempts → Task 1 (schema), Task 5 (constants), Task 6/9 (enforcement).
- Register returns no token; mandatory verify → Task 9.
- Login blocks unverified accounts (403) → Task 9.
- verify/request, verify/confirm, password/forgot, password/reset endpoints → Task 9.
- No enumeration on verify/request and password/forgot → Task 9 (`ByEmail` failure treated as success).
- Session revocation via `password_changed_at` → Task 7 (column + query), Task 8 (middleware).
- Interrupted verification handled by the login-403 re-route, no persisted client state required → Task 11 (mode machine; login catch branch).
- Mobile screens (verify, forgot, reset) → Task 11.
- Contracts → Task 10.
- Out of scope items (deep links, IP rate limiting, cleanup job, email change) → intentionally not represented by any task.
