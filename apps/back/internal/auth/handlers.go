package auth

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"net/mail"
	"net/netip"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"golang.org/x/crypto/bcrypt"

	"saecula/back/internal/httpx"
	"saecula/back/internal/mailer"
	"saecula/back/internal/ratelimit"
)

// API serves /auth. All collaborators are injected as interfaces, so
// storage, token strategy, and mail delivery are swappable.
type API struct {
	users   UserRepository
	tokens  TokenIssuer
	codes   CodeRepository
	mail    mailer.Mailer
	limiter *ratelimit.Window
	google  GoogleVerifier // nil until EnableGoogle
}

func NewAPI(users UserRepository, tokens TokenIssuer, codes CodeRepository, mail mailer.Mailer, ratePerMin int) *API {
	return &API{users: users, tokens: tokens, codes: codes, mail: mail, limiter: ratelimit.New(ratePerMin)}
}

// EnableGoogle turns on Google sign-in.
func (a *API) EnableGoogle(v GoogleVerifier) { a.google = v }

// dummyPasswordHash is a real bcrypt hash of an arbitrary password, compared
// against when the email is unknown or its account has no password, so that both
// cost the same wall-clock time as a wrong password on a real one.
var dummyPasswordHash = mustHash("saecula-timing-oracle-dummy-password")

func mustHash(password string) string {
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		panic(err)
	}
	return string(hash)
}

// maxPasswordBytes is where bcrypt stops: it refuses anything longer. Accented
// letters take two bytes, so in characters the limit can be lower.
const maxPasswordBytes = 72

func validPasswordLength(password string) bool {
	return len(password) >= 8 && len(password) <= maxPasswordBytes
}

// normalizeEmail canonicalizes an email address for storage and lookup:
// lowercased, trimmed. Applied consistently everywhere an email is read
// from a request, so casing never creates a duplicate identity.
func normalizeEmail(email string) string {
	return strings.ToLower(strings.TrimSpace(email))
}

func (a *API) Pattern() string { return "/auth" }

func (a *API) Routes() chi.Router {
	r := chi.NewRouter()
	r.Use(a.throttle)
	r.Post("/register", a.Register)
	r.Post("/login", a.Login)
	r.Post("/google", a.Google)
	r.Post("/verify/request", a.VerifyRequest)
	r.Post("/verify/confirm", a.VerifyConfirm)
	r.Post("/password/forgot", a.PasswordForgot)
	r.Post("/password/reset", a.PasswordReset)
	return r
}

// throttle caps requests per client across every auth endpoint. All of them
// either check a secret someone could guess or send an email.
func (a *API) throttle(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !a.limiter.Allow(clientKey(r.Context())) {
			httpx.WriteError(w, http.StatusTooManyRequests, "too many requests, slow down")
			return
		}
		next.ServeHTTP(w, r)
	})
}

// clientKey identifies the caller for rate limiting. An IPv6 subscriber holds a
// whole /64, so counting single addresses would hand out unlimited budgets.
func clientKey(ctx context.Context) string {
	addr := middleware.GetClientIPAddr(ctx)
	if addr.Is6() {
		return netip.PrefixFrom(addr, 64).Masked().String()
	}
	return addr.String()
}

type credentialsRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

type emailRequest struct {
	Email string `json:"email"`
}

type verifyConfirmRequest struct {
	Email string `json:"email"`
	Code  string `json:"code"`
}

type passwordResetRequest struct {
	Email       string `json:"email"`
	Code        string `json:"code"`
	NewPassword string `json:"new_password"`
}

type authResponse struct {
	Token     string    `json:"token"`
	ExpiresAt time.Time `json:"expires_at"`
	User      userDTO   `json:"user"`
	// The first time anyone gets into the account, for the welcome.
	FirstSignIn bool `json:"first_sign_in,omitempty"`
}

type registerResponse struct {
	User userDTO `json:"user"`
}

type userDTO struct {
	ID            string `json:"id"`
	Email         string `json:"email"`
	EmailVerified bool   `json:"email_verified"`
	Role          string `json:"role"`
}

func (a *API) Register(w http.ResponseWriter, r *http.Request) {
	var req credentialsRequest
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}
	req.Email = normalizeEmail(req.Email)
	if _, err := mail.ParseAddress(req.Email); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "invalid email address")
		return
	}
	if !validPasswordLength(req.Password) {
		httpx.WriteError(w, http.StatusBadRequest, "password must be between 8 and 72 characters")
		return
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
	if err != nil {
		slog.Error("bcrypt hash", "error", err)
		httpx.WriteError(w, http.StatusInternalServerError, "internal error")
		return
	}

	user, err := a.users.Create(r.Context(), req.Email, string(hash))
	if errors.Is(err, ErrEmailTaken) {
		httpx.WriteError(w, http.StatusConflict, "email already registered")
		return
	}
	if err != nil {
		slog.Error("create user", "error", err)
		httpx.WriteError(w, http.StatusInternalServerError, "internal error")
		return
	}

	if err := a.sendCode(r.Context(), user, CodePurposeVerify, "Verify your email"); err != nil {
		slog.Error("send verify code", "error", err)
	}

	httpx.WriteJSON(w, http.StatusCreated, registerResponse{User: toUserDTO(user)})
}

func (a *API) Login(w http.ResponseWriter, r *http.Request) {
	var req credentialsRequest
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}
	req.Email = normalizeEmail(req.Email)

	user, err := a.users.ByEmail(r.Context(), req.Email)
	if errors.Is(err, ErrUserNotFound) || (err == nil && user.PasswordHash == "") {
		bcrypt.CompareHashAndPassword([]byte(dummyPasswordHash), []byte(req.Password)) //nolint:errcheck // dummy compare purely to burn equivalent time; result is never meaningful
		httpx.WriteError(w, http.StatusUnauthorized, "invalid credentials")
		return
	}
	if err != nil {
		slog.Error("lookup user", "error", err)
		httpx.WriteError(w, http.StatusInternalServerError, "internal error")
		return
	}

	if bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(req.Password)) != nil {
		httpx.WriteError(w, http.StatusUnauthorized, "invalid credentials")
		return
	}

	if !user.EmailVerified {
		httpx.WriteError(w, http.StatusForbidden, "email not verified")
		return
	}

	a.respondWithToken(w, user, false)
}

func (a *API) VerifyRequest(w http.ResponseWriter, r *http.Request) {
	var req emailRequest
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}
	req.Email = normalizeEmail(req.Email)

	user, err := a.users.ByEmail(r.Context(), req.Email)
	if err != nil {
		// Unknown email: respond exactly like success, no enumeration.
		httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"})
		return
	}
	if user.EmailVerified {
		httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"})
		return
	}

	if a.onCooldown(r.Context(), user.ID, CodePurposeVerify) {
		// Same generic 200 as the unknown-email and already-verified cases
		// above: a distinct cooldown response would let a caller learn that
		// an account exists by requesting twice in a row.
		httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"})
		return
	}

	if err := a.sendCode(r.Context(), user, CodePurposeVerify, "Verify your email"); err != nil {
		slog.Error("send verify code", "error", err)
		httpx.WriteError(w, http.StatusInternalServerError, "internal error")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func (a *API) VerifyConfirm(w http.ResponseWriter, r *http.Request) {
	var req verifyConfirmRequest
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}
	req.Email = normalizeEmail(req.Email)

	user, err := a.users.ByEmail(r.Context(), req.Email)
	if err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "invalid or expired code")
		return
	}

	if err := a.codes.Consume(r.Context(), user.ID, CodePurposeVerify, req.Code); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "invalid or expired code")
		return
	}

	if err := a.users.MarkEmailVerified(r.Context(), user.ID); err != nil {
		slog.Error("mark email verified", "error", err)
		httpx.WriteError(w, http.StatusInternalServerError, "internal error")
		return
	}
	first := !user.EmailVerified
	user.EmailVerified = true

	a.respondWithToken(w, user, first)
}

func (a *API) PasswordForgot(w http.ResponseWriter, r *http.Request) {
	var req emailRequest
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}
	req.Email = normalizeEmail(req.Email)

	user, err := a.users.ByEmail(r.Context(), req.Email)
	if err != nil {
		httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"})
		return
	}

	if a.onCooldown(r.Context(), user.ID, CodePurposeReset) {
		// Same generic 200 as the unknown-email case above: a distinct
		// cooldown response would let a caller learn that an account exists
		// by requesting twice in a row.
		httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"})
		return
	}

	if err := a.sendCode(r.Context(), user, CodePurposeReset, "Reset your password"); err != nil {
		slog.Error("send reset code", "error", err)
		httpx.WriteError(w, http.StatusInternalServerError, "internal error")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func (a *API) PasswordReset(w http.ResponseWriter, r *http.Request) {
	var req passwordResetRequest
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}
	req.Email = normalizeEmail(req.Email)
	if !validPasswordLength(req.NewPassword) {
		httpx.WriteError(w, http.StatusBadRequest, "password must be between 8 and 72 characters")
		return
	}

	user, err := a.users.ByEmail(r.Context(), req.Email)
	if err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "invalid or expired code")
		return
	}

	if err := a.codes.Consume(r.Context(), user.ID, CodePurposeReset, req.Code); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "invalid or expired code")
		return
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(req.NewPassword), bcrypt.DefaultCost)
	if err != nil {
		slog.Error("bcrypt hash", "error", err)
		httpx.WriteError(w, http.StatusInternalServerError, "internal error")
		return
	}
	if err := a.users.UpdatePassword(r.Context(), user.ID, string(hash)); err != nil {
		slog.Error("update password", "error", err)
		httpx.WriteError(w, http.StatusInternalServerError, "internal error")
		return
	}

	httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

// sendCode generates a fresh code, persists it, and emails it.
func (a *API) sendCode(ctx context.Context, user *User, purpose CodePurpose, subject string) error {
	code, err := generateCode()
	if err != nil {
		return err
	}
	err = a.codes.Create(ctx, user.ID, purpose, code)
	if errors.Is(err, ErrTooManyCodes) {
		// Not an error to the caller: a distinct response would reveal that the
		// account exists.
		slog.Warn("daily code cap reached, not sending", "user_id", user.ID, "purpose", purpose)
		return nil
	}
	if err != nil {
		return err
	}
	return a.mail.Send(ctx, user.Email, subject, "Your Saecula code: "+code)
}

// onCooldown reports whether the most recent code for userID/purpose was
// created within the resend cooldown window. A user with no active code
// (e.g. already consumed) is never on cooldown.
func (a *API) onCooldown(ctx context.Context, userID string, purpose CodePurpose) bool {
	active, err := a.codes.Active(ctx, userID, purpose)
	if errors.Is(err, ErrNoActiveCode) {
		return false
	}
	if err != nil {
		return true // fail closed: a DB problem shouldn't silently disable the cooldown
	}
	return time.Since(active.CreatedAt) < codeResendCooldown
}

func (a *API) respondWithToken(w http.ResponseWriter, user *User, first bool) {
	token, expiresAt, err := a.tokens.Issue(user.ID, user.Email)
	if err != nil {
		slog.Error("issue token", "error", err)
		httpx.WriteError(w, http.StatusInternalServerError, "internal error")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, authResponse{
		Token:       token,
		ExpiresAt:   expiresAt,
		User:        toUserDTO(user),
		FirstSignIn: first,
	})
}

func toUserDTO(user *User) userDTO {
	return userDTO{ID: user.ID, Email: user.Email, EmailVerified: user.EmailVerified, Role: user.Role}
}
