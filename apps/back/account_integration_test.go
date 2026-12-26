package main

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"testing"
	"time"

	"saecula/back/internal/auth"
)

// fakeGoogle reads its tokens as "subject email hosted|foreign".
type fakeGoogle struct{}

func (fakeGoogle) Verify(_ context.Context, token string) (*auth.GoogleIdentity, error) {
	parts := strings.Fields(token)
	if len(parts) != 3 {
		return nil, errors.New("bad token")
	}
	return &auth.GoogleIdentity{Subject: parts[0], Email: parts[1], HostsEmail: parts[2] == "hosted"}, nil
}

func unique(prefix string) string { return fmt.Sprintf("%s-%d", prefix, time.Now().UnixNano()) }

func googleSignIn(t *testing.T, token string) (*http.Response, []byte) {
	t.Helper()
	return do(t, http.MethodPost, "/auth/google", map[string]string{"id_token": token}, "")
}

func mustGoogle(t *testing.T, token string) authResponse {
	t.Helper()
	resp, raw := googleSignIn(t, token)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("google sign-in = %d (%s)", resp.StatusCode, raw)
	}
	return decode[authResponse](t, raw)
}

func login(t *testing.T, email, password string) int {
	t.Helper()
	resp, _ := do(t, http.MethodPost, "/auth/login", map[string]string{"email": email, "password": password}, "")
	return resp.StatusCode
}

func TestGoogleOpensAnAccountAndFindsItAgain(t *testing.T) {
	sub := unique("sub")
	email := sub + "@gmail.com"
	first := mustGoogle(t, sub+" "+email+" hosted")
	if first.Token == "" || first.User.Email != email || !first.User.EmailVerified {
		t.Fatalf("malformed answer: %+v", first)
	}
	// The Google account id is what counts: its address may change.
	again := mustGoogle(t, sub+" new-"+email+" hosted")
	if again.User.ID != first.User.ID || again.User.Email != email {
		t.Fatalf("got another account: %+v", again)
	}
	for _, password := range []string{"", "whatever-password", "saecula-timing-oracle-dummy-password"} {
		if got := login(t, email, password); got != http.StatusUnauthorized {
			t.Errorf("password %q on an account without one = %d, want 401", password, got)
		}
	}
	if resp, _ := googleSignIn(t, "garbage"); resp.StatusCode != http.StatusUnauthorized {
		t.Errorf("bad google token = %d, want 401", resp.StatusCode)
	}
}

func TestOnlyTheFirstSignInIsMarked(t *testing.T) {
	sub := unique("sub")
	google := sub + " " + sub + "@gmail.com hosted"
	if !mustGoogle(t, google).FirstSignIn {
		t.Error("google opened the account without saying so")
	}
	if mustGoogle(t, google).FirstSignIn {
		t.Error("google says that a known account is new")
	}

	_, email := registerUser(t)
	_, raw := do(t, http.MethodPost, "/auth/verify/confirm", map[string]string{"email": email, "code": testMailer.codeFor(t, email)}, "")
	if !decode[authResponse](t, raw).FirstSignIn {
		t.Errorf("confirming the email is the first way in: %s", raw)
	}
	_, raw = do(t, http.MethodPost, "/auth/login", map[string]string{"email": email, "password": "correct-horse"}, "")
	if got := decode[authResponse](t, raw); got.Token == "" || got.FirstSignIn {
		t.Errorf("a login is not the first way in: %s", raw)
	}

	// Registered, never confirmed, and in through Google.
	_, pending := registerUser(t)
	if !mustGoogle(t, unique("sub")+" "+pending+" hosted").FirstSignIn {
		t.Error("nobody had been in this account before")
	}
}

func TestGoogleJoinsAnAccountWithAVerifiedEmail(t *testing.T) {
	id, email := registerUser(t)
	code := testMailer.codeFor(t, email)
	if resp, raw := do(t, http.MethodPost, "/auth/verify/confirm", map[string]string{"email": email, "code": code}, ""); resp.StatusCode != http.StatusOK {
		t.Fatalf("verify = %d (%s)", resp.StatusCode, raw)
	}

	// Google does not host this address, so it cannot vouch for who owns it now.
	if resp, _ := googleSignIn(t, unique("sub")+" "+email+" foreign"); resp.StatusCode != http.StatusConflict {
		t.Fatalf("foreign address = %d, want 409", resp.StatusCode)
	}
	if got := mustGoogle(t, unique("sub")+" "+email+" hosted"); got.User.ID != id {
		t.Fatalf("joined %s, want %s", got.User.ID, id)
	}
	if got := login(t, email, "correct-horse"); got != http.StatusOK {
		t.Errorf("the password stopped working: %d", got)
	}
	// A second Google account with the same address, as when a domain reuses it.
	if resp, _ := googleSignIn(t, unique("sub")+" "+email+" hosted"); resp.StatusCode != http.StatusConflict {
		t.Errorf("second google account = %d, want 409", resp.StatusCode)
	}
}

// Someone can register another person's address and wait. When its owner arrives
// through Google, the password set by the stranger must not open the account.
func TestGoogleDropsThePasswordOfAnUnverifiedAccount(t *testing.T) {
	id, email := registerUser(t)
	got := mustGoogle(t, unique("sub")+" "+email+" foreign")
	if got.User.ID != id || !got.User.EmailVerified {
		t.Fatalf("malformed answer: %+v", got)
	}
	if status := login(t, email, "correct-horse"); status != http.StatusUnauthorized {
		t.Fatalf("the stranger's password = %d, want 401", status)
	}
}

func TestDeleteAccountWithPassword(t *testing.T) {
	token := authToken(t)
	resp, raw := do(t, http.MethodGet, "/api/account", nil, token)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("account = %d (%s)", resp.StatusCode, raw)
	}
	account := decode[struct {
		Email       string `json:"email"`
		HasPassword bool   `json:"has_password"`
		HasGoogle   bool   `json:"has_google"`
	}](t, raw)
	if account.Email == "" || !account.HasPassword || account.HasGoogle {
		t.Fatalf("malformed account: %+v", account)
	}
	if resp, raw := do(t, http.MethodPost, "/api/feedback", map[string]string{
		"message": "Delete me too", "platform": "web", "app_version": "1.0.0",
	}, token); resp.StatusCode != http.StatusCreated {
		t.Fatalf("feedback = %d (%s)", resp.StatusCode, raw)
	}

	for name, body := range map[string]map[string]string{
		"nothing":        {},
		"wrong password": {"password": "not-this-one"},
		"google":         {"google_id_token": unique("sub") + " " + account.Email + " hosted"},
	} {
		if resp, raw := do(t, http.MethodDelete, "/api/account", body, token); resp.StatusCode != http.StatusForbidden {
			t.Fatalf("delete with %s = %d, want 403 (%s)", name, resp.StatusCode, raw)
		}
	}
	if resp, raw := do(t, http.MethodDelete, "/api/account", map[string]string{"password": "correct-horse"}, token); resp.StatusCode != http.StatusOK {
		t.Fatalf("delete = %d (%s)", resp.StatusCode, raw)
	}

	if resp, _ := do(t, http.MethodGet, "/api/account", nil, token); resp.StatusCode != http.StatusUnauthorized {
		t.Errorf("token of a deleted user = %d, want 401", resp.StatusCode)
	}
	if got := login(t, account.Email, "correct-horse"); got != http.StatusUnauthorized {
		t.Errorf("login of a deleted user = %d, want 401", got)
	}
	var left int
	if err := testPool(t).QueryRow(context.Background(),
		`SELECT count(*) FROM feedback WHERE message = 'Delete me too'`).Scan(&left); err != nil {
		t.Fatal(err)
	}
	if left != 0 {
		t.Errorf("%d feedback rows outlived the account", left)
	}
}

func TestDeleteAccountWithGoogle(t *testing.T) {
	sub := unique("sub")
	identity := sub + " " + sub + "@gmail.com hosted"
	session := mustGoogle(t, identity)
	for name, body := range map[string]map[string]string{
		"empty password": {"password": ""},
		"dummy password": {"password": "saecula-timing-oracle-dummy-password"},
		"another google": {"google_id_token": unique("sub") + " " + sub + "@gmail.com hosted"},
	} {
		if resp, _ := do(t, http.MethodDelete, "/api/account", body, session.Token); resp.StatusCode != http.StatusForbidden {
			t.Fatalf("delete with %s = %d, want 403", name, resp.StatusCode)
		}
	}
	if resp, raw := do(t, http.MethodDelete, "/api/account", map[string]string{"google_id_token": identity}, session.Token); resp.StatusCode != http.StatusOK {
		t.Fatalf("delete = %d (%s)", resp.StatusCode, raw)
	}
	if again := mustGoogle(t, identity); again.User.ID == session.User.ID {
		t.Error("the old account is still there")
	}
}

func TestFeedbackReachesTheAdmins(t *testing.T) {
	token := authToken(t)
	message := unique("The psalm is cut")
	for name, body := range map[string]map[string]string{
		"blank":        {"message": "  \n ", "platform": "web", "app_version": "1.0.0"},
		"too long":     {"message": strings.Repeat("ñ", 4001), "platform": "web", "app_version": "1.0.0"},
		"bad platform": {"message": "Hello", "platform": "toaster", "app_version": "1.0.0"},
		"long version": {"message": "Hello", "platform": "web", "app_version": strings.Repeat("1", 65)},
	} {
		if resp, _ := do(t, http.MethodPost, "/api/feedback", body, token); resp.StatusCode != http.StatusBadRequest {
			t.Errorf("%s = %d, want 400", name, resp.StatusCode)
		}
	}
	if resp, raw := do(t, http.MethodPost, "/api/feedback", map[string]string{
		"message": " " + message + " ", "platform": "android", "app_version": "1.2.0",
	}, token); resp.StatusCode != http.StatusCreated {
		t.Fatalf("feedback = %d (%s)", resp.StatusCode, raw)
	}

	if resp, _ := do(t, http.MethodGet, "/api/feedback", nil, token); resp.StatusCode != http.StatusForbidden {
		t.Fatalf("a user reading the feedback = %d, want 403", resp.StatusCode)
	}
	resp, raw := do(t, http.MethodGet, "/api/feedback", nil, adminToken(t))
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("list = %d (%s)", resp.StatusCode, raw)
	}
	list := decode[struct {
		Feedback []struct {
			ID         string    `json:"id"`
			Email      string    `json:"email"`
			Message    string    `json:"message"`
			Platform   string    `json:"platform"`
			AppVersion string    `json:"app_version"`
			CreatedAt  time.Time `json:"created_at"`
		} `json:"feedback"`
	}](t, raw)
	if len(list.Feedback) == 0 {
		t.Fatal("empty list")
	}
	newest := list.Feedback[0]
	if newest.Message != message || newest.Platform != "android" || newest.AppVersion != "1.2.0" || newest.Email == "" || newest.CreatedAt.IsZero() {
		t.Fatalf("newest = %+v", newest)
	}
}

func TestAReportedAnswerReachesTheAdmins(t *testing.T) {
	token := authToken(t)
	answer := unique("Saint Peter wrote the Psalms")
	for name, body := range map[string]map[string]string{
		"a question alone": {"question": "Who wrote the Psalms?", "platform": "web"},
		"blank answer":     {"question": "Who wrote the Psalms?", "answer": " \n", "platform": "web"},
		"long answer":      {"answer": strings.Repeat("ñ", 50_001), "platform": "web"},
		"long question":    {"question": strings.Repeat("ñ", 4001), "answer": answer, "platform": "web"},
	} {
		if resp, _ := do(t, http.MethodPost, "/api/feedback", body, token); resp.StatusCode != http.StatusBadRequest {
			t.Errorf("%s = %d, want 400", name, resp.StatusCode)
		}
	}
	// The reason is optional: whoever reports an answer need not explain it.
	if resp, raw := do(t, http.MethodPost, "/api/feedback", map[string]string{
		"question": "Who wrote the Psalms?", "answer": answer, "platform": "android", "app_version": "1.2.0",
	}, token); resp.StatusCode != http.StatusCreated {
		t.Fatalf("report = %d (%s)", resp.StatusCode, raw)
	}

	_, raw := do(t, http.MethodGet, "/api/feedback", nil, adminToken(t))
	list := decode[struct {
		Feedback []struct {
			Message  string `json:"message"`
			Question string `json:"question"`
			Answer   string `json:"answer"`
		} `json:"feedback"`
	}](t, raw)
	if len(list.Feedback) == 0 {
		t.Fatal("empty list")
	}
	if newest := list.Feedback[0]; newest.Answer != answer || newest.Question != "Who wrote the Psalms?" || newest.Message != "" {
		t.Fatalf("newest = %+v", newest)
	}
}
