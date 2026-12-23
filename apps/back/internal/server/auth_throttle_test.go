package server_test

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"saecula/back/internal/auth"
	"saecula/back/internal/server"
)

const authRatePerMin = 2

func authServer(t *testing.T, cfg server.Config) *httptest.Server {
	t.Helper()
	// Every request below is rejected on its JSON or its email before a
	// repository is reached, so the collaborators are never dereferenced.
	cfg.PublicAPIs = []server.API{auth.NewAPI(nil, nil, nil, nil, authRatePerMin)}
	ts := httptest.NewServer(server.New(cfg).Handler())
	t.Cleanup(ts.Close)
	return ts
}

// post sends a malformed body over a brand-new connection, so each call comes
// from a different source port.
func post(t *testing.T, url, forwardedFor string) int {
	t.Helper()
	req, err := http.NewRequest(http.MethodPost, url, strings.NewReader("{"))
	if err != nil {
		t.Fatal(err)
	}
	if forwardedFor != "" {
		req.Header.Set("X-Forwarded-For", forwardedFor)
		req.Header.Set("X-Real-IP", forwardedFor)
	}
	client := &http.Client{Transport: &http.Transport{DisableKeepAlives: true}}
	res, err := client.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = res.Body.Close() }()
	_, _ = io.Copy(io.Discard, res.Body)
	return res.StatusCode
}

func TestEveryAuthRouteIsThrottledPerClient(t *testing.T) {
	for _, path := range []string{
		"/auth/register", "/auth/login",
		"/auth/verify/request", "/auth/verify/confirm",
		"/auth/password/forgot", "/auth/password/reset",
	} {
		t.Run(path, func(t *testing.T) {
			ts := authServer(t, server.Config{})
			for i := range authRatePerMin {
				if got := post(t, ts.URL+path, ""); got != http.StatusBadRequest {
					t.Fatalf("request %d = %d, want 400", i+1, got)
				}
			}
			if got := post(t, ts.URL+path, ""); got != http.StatusTooManyRequests {
				t.Fatalf("request over the limit = %d, want 429", got)
			}
		})
	}
}

func TestForwardedHeadersAreIgnoredWithoutATrustedProxy(t *testing.T) {
	ts := authServer(t, server.Config{})
	for i, ip := range []string{"203.0.113.1", "203.0.113.2"} {
		if got := post(t, ts.URL+"/auth/login", ip); got != http.StatusBadRequest {
			t.Fatalf("request %d = %d, want 400", i+1, got)
		}
	}
	if got := post(t, ts.URL+"/auth/login", "203.0.113.3"); got != http.StatusTooManyRequests {
		t.Fatalf("spoofed X-Forwarded-For = %d, want 429", got)
	}
}

func TestTrustedProxyIdentifiesTheRealClient(t *testing.T) {
	ts := authServer(t, server.Config{TrustedProxies: []string{"127.0.0.0/8"}})
	login := ts.URL + "/auth/login"

	for i := range authRatePerMin {
		if got := post(t, login, "203.0.113.1"); got != http.StatusBadRequest {
			t.Fatalf("request %d = %d, want 400", i+1, got)
		}
	}
	// The proxy appends the address it saw, so whatever the client put in
	// front of it must not earn a fresh budget.
	if got := post(t, login, "198.51.100.9, 203.0.113.1"); got != http.StatusTooManyRequests {
		t.Fatalf("client-supplied prefix = %d, want 429", got)
	}
	if got := post(t, login, "203.0.113.2"); got != http.StatusBadRequest {
		t.Fatalf("a different client = %d, want its own budget", got)
	}
}

func TestIPv6ClientsAreThrottledByNetwork(t *testing.T) {
	ts := authServer(t, server.Config{TrustedProxies: []string{"127.0.0.0/8"}})
	login := ts.URL + "/auth/login"

	for _, ip := range []string{"2001:db8:1:1::1", "2001:db8:1:1::2"} {
		if got := post(t, login, ip); got != http.StatusBadRequest {
			t.Fatalf("%s = %d, want 400", ip, got)
		}
	}
	if got := post(t, login, "2001:db8:1:1::3"); got != http.StatusTooManyRequests {
		t.Fatalf("same /64 = %d, want 429", got)
	}
	if got := post(t, login, "2001:db8:1:2::1"); got != http.StatusBadRequest {
		t.Fatalf("another /64 = %d, want its own budget", got)
	}
}
