package cmd

import (
	"context"
	"os"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/spf13/cobra"
)

// The backend refuses to log in an unverified account, and nobody can read the
// verification email of a seeded one.
func TestSeededDevAccountsAreReadyToLogIn(t *testing.T) {
	dsn := os.Getenv("POSTGRES_DSN")
	if dsn == "" {
		t.Skip("POSTGRES_DSN is not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()

	// An account left unverified by an earlier seed must be repaired too.
	if _, err := pool.Exec(ctx, `UPDATE users SET email_verified = false WHERE email = 'test@saecula.app'`); err != nil {
		t.Fatal(err)
	}

	defer func(saved string) { seedOpts.postgresDSN, seedOpts.testUser, seedOpts.testAdmin = saved, false, false }(seedOpts.postgresDSN)
	seedOpts.postgresDSN, seedOpts.testUser, seedOpts.testAdmin = dsn, true, true
	cmd := &cobra.Command{}
	cmd.SetContext(ctx)

	t.Setenv("APP_ENV", "production")
	if err := runSeed(cmd, nil); err == nil {
		t.Fatal("dev credentials must be refused in production")
	}
	t.Setenv("APP_ENV", "")
	if err := runSeed(cmd, nil); err != nil {
		t.Fatal(err)
	}

	for email, wantRole := range map[string]string{"test@saecula.app": "user", "admin@saecula.app": "admin"} {
		var verified bool
		var role string
		if err := pool.QueryRow(ctx, `SELECT email_verified, role FROM users WHERE email = $1`, email).Scan(&verified, &role); err != nil {
			t.Fatalf("%s: %v", email, err)
		}
		if !verified || role != wantRole {
			t.Errorf("%s: verified=%v role=%q, want verified %q", email, verified, role, wantRole)
		}
	}
}
