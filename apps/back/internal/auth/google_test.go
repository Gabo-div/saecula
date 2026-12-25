package auth

import (
	"context"
	"crypto/rand"
	"crypto/rsa"
	"encoding/base64"
	"encoding/json"
	"math/big"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

const testClientID = "web-client.apps.googleusercontent.com"

func TestGoogleTokensAreChecked(t *testing.T) {
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}
	certs := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_ = json.NewEncoder(w).Encode(map[string]any{"keys": []map[string]string{{
			"alg": "RS256", "kty": "RSA", "kid": "k1", "use": "sig",
			"n": base64.RawURLEncoding.EncodeToString(key.N.Bytes()),
			"e": base64.RawURLEncoding.EncodeToString(big.NewInt(int64(key.E)).Bytes()),
		}}})
	}))
	defer certs.Close()
	verifier, err := newGoogleVerifier(testClientID, certs.URL)
	if err != nil {
		t.Fatal(err)
	}

	sign := func(change func(jwt.MapClaims)) string {
		claims := jwt.MapClaims{
			"iss": "https://accounts.google.com", "aud": testClientID, "sub": "1001",
			"email": "Ana@Gmail.com", "email_verified": true,
			"iat": time.Now().Unix(), "exp": time.Now().Add(time.Hour).Unix(),
		}
		change(claims)
		token := jwt.NewWithClaims(jwt.SigningMethodRS256, claims)
		token.Header["kid"] = "k1"
		signed, err := token.SignedString(key)
		if err != nil {
			t.Fatal(err)
		}
		return signed
	}

	for name, tc := range map[string]struct {
		change func(jwt.MapClaims)
		want   *GoogleIdentity // nil when the token must be refused
	}{
		"gmail":            {func(jwt.MapClaims) {}, &GoogleIdentity{Subject: "1001", Email: "ana@gmail.com", HostsEmail: true}},
		"short issuer":     {func(c jwt.MapClaims) { c["iss"] = "accounts.google.com" }, &GoogleIdentity{Subject: "1001", Email: "ana@gmail.com", HostsEmail: true}},
		"workspace":        {func(c jwt.MapClaims) { c["email"], c["hd"] = "ana@parroquia.org", "parroquia.org" }, &GoogleIdentity{Subject: "1001", Email: "ana@parroquia.org", HostsEmail: true}},
		"another provider": {func(c jwt.MapClaims) { c["email"] = "ana@example.com" }, &GoogleIdentity{Subject: "1001", Email: "ana@example.com"}},
		"other app":        {func(c jwt.MapClaims) { c["aud"] = "someone-else" }, nil},
		"other issuer":     {func(c jwt.MapClaims) { c["iss"] = "https://evil.example" }, nil},
		"expired":          {func(c jwt.MapClaims) { c["exp"] = time.Now().Add(-time.Hour).Unix() }, nil},
		"unverified email": {func(c jwt.MapClaims) { c["email_verified"] = false }, nil},
		"no email":         {func(c jwt.MapClaims) { delete(c, "email") }, nil},
		"no subject":       {func(c jwt.MapClaims) { delete(c, "sub") }, nil},
	} {
		t.Run(name, func(t *testing.T) {
			got, err := verifier.Verify(context.Background(), sign(tc.change))
			if tc.want == nil {
				if err == nil {
					t.Fatalf("accepted as %+v", got)
				}
				return
			}
			if err != nil {
				t.Fatal(err)
			}
			if *got != *tc.want {
				t.Fatalf("got %+v, want %+v", *got, *tc.want)
			}
		})
	}
}

func TestGoogleSignInIsOffWithoutAClientID(t *testing.T) {
	api := NewAPI(nil, nil, nil, nil, 0)
	rec := httptest.NewRecorder()
	api.Routes().ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/google", nil))
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("got %d, want 503", rec.Code)
	}
}
