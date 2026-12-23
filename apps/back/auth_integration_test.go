package main

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"saecula/back/internal/auth"
	"saecula/back/internal/config"
	"saecula/back/internal/db"
)

func testPool(t *testing.T) *pgxpool.Pool {
	t.Helper()
	cfg, err := config.Load()
	if err != nil {
		t.Fatal(err)
	}
	pool, err := db.NewPostgresPool(context.Background(), cfg.PostgresDSN)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	return pool
}

func registerUser(t *testing.T) (id, email string) {
	t.Helper()
	email = fmt.Sprintf("itest-%d@example.com", time.Now().UnixNano())
	resp, raw := do(t, http.MethodPost, "/auth/register", map[string]string{
		"email": email, "password": "correct-horse",
	}, "")
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("register = %d (%s)", resp.StatusCode, raw)
	}
	return decode[registerResponse](t, raw).User.ID, email
}

// Each code allows a handful of guesses, so the number of codes an account can
// be sent per day is what bounds an attacker guessing one.
func TestAuthCodesAreCappedPerAccountPerDay(t *testing.T) {
	ctx := context.Background()
	pool := testPool(t)
	codes := auth.NewPostgresCodeRepository(pool)
	userID, email := registerUser(t)

	for i := range 10 {
		if err := codes.Create(ctx, userID, auth.CodePurposeReset, fmt.Sprintf("%06d", i)); err != nil {
			t.Fatalf("code %d: %v", i+1, err)
		}
	}
	if err := codes.Create(ctx, userID, auth.CodePurposeReset, "999999"); !errors.Is(err, auth.ErrTooManyCodes) {
		t.Fatalf("11th code = %v, want ErrTooManyCodes", err)
	}
	if err := codes.Create(ctx, userID, auth.CodePurposeVerify, "111111"); err != nil {
		t.Fatalf("the other purpose has its own budget: %v", err)
	}

	// Past the resend cooldown the cap is what stops the email, and the answer
	// stays the generic 200 so it does not reveal that the account exists.
	if _, err := pool.Exec(ctx, `UPDATE auth_codes SET created_at = now() - interval '2 minutes' WHERE user_id = $1`, userID); err != nil {
		t.Fatal(err)
	}
	before := testMailer.codeFor(t, email)
	resp, raw := do(t, http.MethodPost, "/auth/password/forgot", map[string]string{"email": email}, "")
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("forgot over the cap = %d, want 200 (%s)", resp.StatusCode, raw)
	}
	if got := testMailer.codeFor(t, email); got != before {
		t.Fatal("an email was sent past the daily cap")
	}

	if _, err := pool.Exec(ctx, `UPDATE auth_codes SET created_at = now() - interval '25 hours' WHERE user_id = $1`, userID); err != nil {
		t.Fatal(err)
	}
	if err := codes.Create(ctx, userID, auth.CodePurposeReset, "222222"); err != nil {
		t.Fatalf("the budget must renew after a day: %v", err)
	}
}
