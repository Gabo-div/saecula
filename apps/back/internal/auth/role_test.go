package auth

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
)

type stubRoles struct {
	role string
	err  error
}

func (s stubRoles) Role(context.Context, string) (string, error) { return s.role, s.err }

func TestRequireAdmin(t *testing.T) {
	for _, tc := range []struct {
		name   string
		roles  stubRoles
		userID string
		want   int
	}{
		{"admin passes", stubRoles{role: RoleAdmin}, "u1", http.StatusOK},
		{"regular user is refused", stubRoles{role: "user"}, "u1", http.StatusForbidden},
		{"no session is refused", stubRoles{role: RoleAdmin}, "", http.StatusUnauthorized},
		{"lookup failure is refused", stubRoles{role: RoleAdmin, err: errors.New("db down")}, "u1", http.StatusInternalServerError},
	} {
		t.Run(tc.name, func(t *testing.T) {
			h := RequireAdmin(tc.roles)(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
				w.WriteHeader(http.StatusOK)
			}))
			req := httptest.NewRequest(http.MethodGet, "/", nil)
			if tc.userID != "" {
				req = req.WithContext(context.WithValue(req.Context(), ctxKeyUserID, tc.userID))
			}
			rec := httptest.NewRecorder()
			h.ServeHTTP(rec, req)
			if rec.Code != tc.want {
				t.Fatalf("status = %d, want %d", rec.Code, tc.want)
			}
		})
	}
}
