package auth

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

// bcrypt refuses more than 72 bytes. Saying so up front matters most on a
// reset, where failing later would already have spent the emailed code.
func TestPasswordLengthIsCheckedFirst(t *testing.T) {
	// No repositories: reaching one would panic.
	api := NewAPI(nil, nil, nil, nil, 0)
	long := strings.Repeat("ñ", 37) // 74 bytes, 37 characters
	for path, body := range map[string]string{
		"/register":       `{"email":"a@b.co","password":"PW"}`,
		"/password/reset": `{"email":"a@b.co","code":"123456","new_password":"PW"}`,
	} {
		for _, pw := range []string{"short", long} {
			rec := httptest.NewRecorder()
			req := httptest.NewRequest(http.MethodPost, path, strings.NewReader(strings.Replace(body, "PW", pw, 1)))
			api.Routes().ServeHTTP(rec, req)
			if rec.Code != http.StatusBadRequest || !strings.Contains(rec.Body.String(), "password must be") {
				t.Errorf("%s with %d bytes = %d %s", path, len(pw), rec.Code, rec.Body)
			}
		}
	}
}
