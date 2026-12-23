package cmd

import (
	"context"
	"fmt"
	"os"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/neo4j/neo4j-go-driver/v5/neo4j"
	"github.com/spf13/cobra"

	"saecula/apikey"
	"saecula/cli/internal/seed"
)

var seedOpts struct {
	files         []string
	citations     []string
	saints        []string
	testUser      bool
	testAdmin     bool
	postgresDSN   string
	neo4jURI      string
	neo4jUser     string
	neo4jPassword string
}

// Dev logins seeded by --test-user and --test-admin. Both use the password
// saecula123 (bcrypt hash, cost 10). Dev only.
const (
	testUserEmail   = "test@saecula.app"
	testAdminEmail  = "admin@saecula.app"
	devPasswordHash = "$2a$10$S4adxo1h8ME7JvrWSSIEbOmdA6yyAKoDV8xdVAGs.mtFx5GXYs2ki"
	// devMCPKey is the API key in the repo's .mcp.json, so an agent can call
	// the local MCP endpoint straight after seeding. Like the password above it
	// is worthless off a hand-seeded dev database, and --test-user refuses to
	// run at all under APP_ENV=production.
	devMCPKey     = "sk_saecula_dev_local_only"
	devMCPKeyName = "dev .mcp.json"
)

var seedCmd = &cobra.Command{
	Use:   "seed",
	Short: "Load generic JSON documents into PostgreSQL and Neo4j",
	Long: `Reads generic document files (produced by scrape, or handwritten —
see apps/cli/data/ for the shape), inserts every text segment into
PostgreSQL (text_documents) and merges the matching concept nodes plus
timeline relationships into Neo4j.

Idempotent: texts upsert via ON CONFLICT, nodes and edges via MERGE —
re-running the same file is safe.`,
	Example: `  saecula-cli seed --file data/bible_cee.json --test-user
  saecula-cli seed --test-user
  saecula-cli seed --file data/jn_3_la.json --file data/ccc_es.json`,
	RunE: runSeed,
}

func runSeed(cmd *cobra.Command, _ []string) error {
	ctx, cancel := context.WithTimeout(cmd.Context(), 5*time.Minute)
	defer cancel()

	if len(seedOpts.files) == 0 && len(seedOpts.citations) == 0 && len(seedOpts.saints) == 0 && !seedOpts.testUser && !seedOpts.testAdmin {
		return fmt.Errorf("nothing to do: pass --file, --citations, --saints, --test-user and/or --test-admin")
	}

	// Postgres is needed for both the dev logins and text documents.
	pool, err := pgxpool.New(ctx, seedOpts.postgresDSN)
	if err != nil {
		return fmt.Errorf("postgres pool: %w", err)
	}
	defer pool.Close()
	if err := pool.Ping(ctx); err != nil {
		return fmt.Errorf("postgres ping: %w", err)
	}

	// Every credential below is published in the repo, so none may ever reach a
	// real deployment.
	if (seedOpts.testUser || seedOpts.testAdmin) && os.Getenv("APP_ENV") == "production" {
		return fmt.Errorf("refusing to seed dev credentials with APP_ENV=production")
	}

	if seedOpts.testAdmin {
		if err := seedDevLogin(ctx, pool, testAdminEmail, "admin"); err != nil {
			return err
		}
	}

	if seedOpts.testUser {
		if err := seedDevLogin(ctx, pool, testUserEmail, "user"); err != nil {
			return err
		}

		if _, err := pool.Exec(ctx,
			`INSERT INTO api_keys (user_id, key_hash, prefix, name)
			 SELECT id, $1, $2, $3 FROM users WHERE email = $4
			 ON CONFLICT (key_hash) DO NOTHING`,
			apikey.Hash(devMCPKey), apikey.Public(devMCPKey), devMCPKeyName,
			testUserEmail); err != nil {
			return fmt.Errorf("seed dev MCP key: %w", err)
		}
		fmt.Printf("dev MCP key ready: %s (used by .mcp.json)\n", devMCPKey)
	}

	if len(seedOpts.files) == 0 && len(seedOpts.citations) == 0 && len(seedOpts.saints) == 0 {
		return nil
	}

	// Neo4j only when there is graph content to seed.
	driver, err := neo4j.NewDriverWithContext(seedOpts.neo4jURI,
		neo4j.BasicAuth(seedOpts.neo4jUser, seedOpts.neo4jPassword, ""))
	if err != nil {
		return fmt.Errorf("neo4j driver: %w", err)
	}
	defer func() { _ = driver.Close(context.Background()) }()
	if err := driver.VerifyConnectivity(ctx); err != nil {
		return fmt.Errorf("neo4j connectivity: %w", err)
	}

	// --- Composition: inject concrete stores into the seeder ---------------
	seeder := seed.New(
		seed.NewPostgresTextStore(pool),
		seed.NewNeo4jGraphStore(driver),
		seed.NewPostgresSaintStore(pool),
	)

	for _, file := range seedOpts.files {
		report, err := seeder.SeedFile(ctx, file)
		if err != nil {
			return fmt.Errorf("%s: %w", file, err)
		}
		fmt.Printf("%s: %d texts upserted, %d nodes and %d relationships merged\n",
			file, report.TextsUpserted, report.NodesMerged, report.RelationshipsMerged)
	}

	for _, file := range seedOpts.citations {
		report, err := seeder.SeedCitations(ctx, file)
		if err != nil {
			return fmt.Errorf("%s: %w", file, err)
		}
		fmt.Printf("%s: %d nodes and %d relationships merged\n",
			file, report.NodesMerged, report.RelationshipsMerged)
	}

	for _, file := range seedOpts.saints {
		report, err := seeder.SeedSaints(ctx, file)
		if err != nil {
			return fmt.Errorf("%s: %w", file, err)
		}
		fmt.Printf("%s: %d names upserted, %d nodes and %d relationships merged\n",
			file, report.TextsUpserted, report.NodesMerged, report.RelationshipsMerged)
	}
	return nil
}

// seedDevLogin creates the account already verified: login refuses unverified
// ones, and nobody receives the code a seeded address would be sent.
func seedDevLogin(ctx context.Context, pool *pgxpool.Pool, email, role string) error {
	if _, err := pool.Exec(ctx,
		`INSERT INTO users (email, password_hash, email_verified, role) VALUES ($1, $2, true, $3)
		 ON CONFLICT (email) DO UPDATE SET email_verified = true, role = EXCLUDED.role`,
		email, devPasswordHash, role); err != nil {
		return fmt.Errorf("seed dev login %s: %w", email, err)
	}
	fmt.Printf("dev login ready: %s / saecula123 (%s)\n", email, role)
	return nil
}

func init() {
	seedCmd.Flags().StringArrayVar(&seedOpts.files, "file", nil, "generic JSON document to seed (repeatable)")
	seedCmd.Flags().StringArrayVar(&seedOpts.citations, "citations", nil,
		"Catechism citation catalog to wire into the graph as Saint/Work nodes + CITES edges (repeatable)")
	seedCmd.Flags().StringArrayVar(&seedOpts.saints, "saints", nil,
		"saints basic-data file (data/saints.json) → saints table, node props, WROTE edges, authored names (repeatable)")
	seedCmd.Flags().BoolVar(&seedOpts.testUser, "test-user", false,
		"seed the dev login test@saecula.app / saecula123 (Postgres only)")
	seedCmd.Flags().BoolVar(&seedOpts.testAdmin, "test-admin", false,
		"seed the dev admin login admin@saecula.app / saecula123 (Postgres only)")

	for _, name := range []string{"file", "citations", "saints"} {
		markJSONFile(seedCmd.Flags(), name)
	}

	// Database flags live on seed only — scrape never touches a database.
	seedCmd.Flags().StringVar(&seedOpts.postgresDSN, "pg-dsn",
		"postgres://saecula:saecula_dev_password@localhost:5432/saecula?sslmode=disable",
		"PostgreSQL connection string")
	seedCmd.Flags().StringVar(&seedOpts.neo4jURI, "neo4j-uri",
		"bolt://localhost:7687", "Neo4j Bolt URI")
	seedCmd.Flags().StringVar(&seedOpts.neo4jUser, "neo4j-user",
		"neo4j", "Neo4j username")
	seedCmd.Flags().StringVar(&seedOpts.neo4jPassword, "neo4j-password",
		"saecula_dev_password", "Neo4j password")
	markSecret(seedCmd.Flags(), "neo4j-password")

	rootCmd.AddCommand(seedCmd)
}
