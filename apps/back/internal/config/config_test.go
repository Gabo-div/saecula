package config

import (
	"slices"
	"testing"
	"time"
)

func TestTrustedProxies(t *testing.T) {
	t.Setenv("TRUSTED_PROXIES", "")
	cfg, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	if len(cfg.TrustedProxies) != 0 {
		t.Fatalf("default = %v, want none", cfg.TrustedProxies)
	}

	t.Setenv("TRUSTED_PROXIES", " 10.0.0.0/8, 127.0.0.1/32 ")
	cfg, err = Load()
	if err != nil {
		t.Fatal(err)
	}
	if want := []string{"10.0.0.0/8", "127.0.0.1/32"}; !slices.Equal(cfg.TrustedProxies, want) {
		t.Fatalf("TrustedProxies = %v, want %v", cfg.TrustedProxies, want)
	}

	t.Setenv("TRUSTED_PROXIES", "10.0.0.1")
	if _, err := Load(); err == nil {
		t.Fatal("an address without a prefix length must be rejected at startup")
	}
}

func TestSessionsLastAMonthByDefault(t *testing.T) {
	t.Setenv("JWT_EXPIRATION", "")
	cfg, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	if want := 30 * 24 * time.Hour; cfg.JWTExpiration != want {
		t.Fatalf("JWTExpiration = %v, want %v", cfg.JWTExpiration, want)
	}
}
