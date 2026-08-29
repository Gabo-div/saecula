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
