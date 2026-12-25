package config

import (
	"fmt"
	"net/netip"
	"os"
	"strconv"
	"strings"
	"time"

	"saecula/images"
)

// Config holds every runtime setting for the backend, sourced from
// environment variables with development-friendly defaults that match
// docker-compose.yml.
type Config struct {
	HTTPAddr string

	// TrustedProxies are the CIDRs of the reverse proxies in front of the
	// backend. Rate limits key on the client IP, so behind a proxy this must be
	// set or every user shares the proxy's budget; without one it must stay
	// empty or clients could forge X-Forwarded-For.
	TrustedProxies []string

	PostgresDSN string

	Neo4jURI      string
	Neo4jUser     string
	Neo4jPassword string

	JWTSecret     []byte
	JWTExpiration time.Duration

	// Email (Resend). Empty ResendAPIKey means dev mode: the mailer logs
	// instead of sending, so verify/reset flows still work locally without a
	// real account. Both are required when APP_ENV=production.
	ResendAPIKey string
	EmailFrom    string

	// AuthRatePerMin caps requests per client IP across all of /auth: it bounds
	// password and code guessing, and outbound mail volume, independent of the
	// per-account resend cooldown and daily code cap.
	AuthRatePerMin int

	// GoogleClientID is the web OAuth client whose ID tokens we accept. Empty
	// turns Google sign-in off.
	GoogleClientID string

	// AI chat (Ask). Chat is enabled only when GeminiAPIKey is set; otherwise
	// the endpoint is mounted but returns 503.
	GeminiAPIKey        string
	ChatModel           string
	ChatMaxToolIters    int
	ChatMaxOutputTokens int // per model call; a thinking model spends it on reasoning too
	ChatRatePerMin      int
	ChatPerDay          int // questions per user and UTC day, 0 for no limit

	// Public MCP endpoint. Mounted only when the chat tools exist, since it
	// serves the same tool layer.
	MCPRatePerMin int

	// ImageBaseURL is the base prepended to the relative image keys in
	// image_assets.variants when building response URLs. Defaults to
	// R2_PUBLIC_BASE (serve straight from R2); set IMAGE_PUBLIC_BASE to route
	// image URLs through the backend proxy instead (e.g. when the client can
	// reach the backend but not the public internet).
	ImageBaseURL string
	// ImageOriginBase is where the /img proxy fetches bytes from — always the
	// real R2 public base. The backend needs internet; the client does not.
	ImageOriginBase string
	// R2 is where the admin panel uploads pictures. Incomplete turns uploads off.
	R2 images.R2Config
}

func Load() (*Config, error) {
	cfg := &Config{
		HTTPAddr:      getEnv("HTTP_ADDR", ":8080"),
		PostgresDSN:   getEnv("POSTGRES_DSN", "postgres://saecula:saecula_dev_password@localhost:5432/saecula?sslmode=disable"),
		Neo4jURI:      getEnv("NEO4J_URI", "bolt://localhost:7687"),
		Neo4jUser:     getEnv("NEO4J_USER", "neo4j"),
		Neo4jPassword: getEnv("NEO4J_PASSWORD", "saecula_dev_password"),
		JWTSecret:     []byte(getEnv("JWT_SECRET", "")),
		JWTExpiration: 30 * 24 * time.Hour,

		ResendAPIKey: getEnv("RESEND_API_KEY", ""),
		EmailFrom:    getEnv("EMAIL_FROM", "Saecula <onboarding@saecula.app>"),

		AuthRatePerMin: getEnvInt("AUTH_RATE_PER_MIN", 10),

		GoogleClientID: getEnv("GOOGLE_CLIENT_ID", ""),

		GeminiAPIKey:        getEnv("GEMINI_API_KEY", ""),
		ChatModel:           getEnv("CHAT_MODEL", "googleai/gemini-flash-latest"),
		ChatMaxToolIters:    getEnvInt("CHAT_MAX_TOOL_ITERS", 5),
		ChatMaxOutputTokens: getEnvInt("CHAT_MAX_OUTPUT_TOKENS", 8192),
		ChatRatePerMin:      getEnvInt("CHAT_RATE_PER_MIN", 20),
		ChatPerDay:          getEnvInt("CHAT_PER_DAY", 30),

		MCPRatePerMin: getEnvInt("MCP_RATE_PER_MIN", 60),

		ImageOriginBase: strings.TrimRight(getEnv("R2_PUBLIC_BASE", ""), "/"),
		R2: images.R2Config{
			Endpoint:  getEnv("R2_ENDPOINT", ""),
			AccessKey: getEnv("R2_ACCESS_KEY", ""),
			Secret:    getEnv("R2_SECRET", ""),
			Bucket:    getEnv("R2_BUCKET", ""),
		},
	}
	cfg.ImageBaseURL = strings.TrimRight(getEnv("IMAGE_PUBLIC_BASE", cfg.ImageOriginBase), "/")

	if len(cfg.JWTSecret) == 0 {
		if os.Getenv("APP_ENV") == "production" {
			return nil, fmt.Errorf("JWT_SECRET must be set in production")
		}
		cfg.JWTSecret = []byte("saecula-insecure-dev-secret-change-me")
	}

	if cfg.ResendAPIKey == "" && os.Getenv("APP_ENV") == "production" {
		return nil, fmt.Errorf("RESEND_API_KEY must be set in production")
	}

	for _, cidr := range strings.Split(os.Getenv("TRUSTED_PROXIES"), ",") {
		cidr = strings.TrimSpace(cidr)
		if cidr == "" {
			continue
		}
		if _, err := netip.ParsePrefix(cidr); err != nil {
			return nil, fmt.Errorf("invalid TRUSTED_PROXIES entry %q (want a CIDR such as 10.0.0.0/8): %w", cidr, err)
		}
		cfg.TrustedProxies = append(cfg.TrustedProxies, cidr)
	}

	if v := os.Getenv("JWT_EXPIRATION"); v != "" {
		d, err := time.ParseDuration(v)
		if err != nil {
			return nil, fmt.Errorf("invalid JWT_EXPIRATION %q: %w", v, err)
		}
		cfg.JWTExpiration = d
	}

	return cfg, nil
}

func getEnv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func getEnvInt(key string, fallback int) int {
	if v := os.Getenv(key); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			return n
		}
	}
	return fallback
}
