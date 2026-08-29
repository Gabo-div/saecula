package auth

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"net/mail"
	"time"

	"github.com/go-chi/chi/v5"
	"golang.org/x/crypto/bcrypt"

	"saecula/back/internal/httpx"
	"saecula/back/internal/mailer"
)

// API serves /auth. All collaborators are injected as interfaces, so
// storage, token strategy, and mail delivery are swappable.
type API struct {
	users  UserRepository
	tokens TokenIssuer
	codes  CodeRepository
	mail   mailer.Mailer
}

func NewAPI(users UserRepository, tokens TokenIssuer, codes CodeRepository, mail mailer.Mailer) *API {
	return &API{users: users, tokens: tokens, codes: codes, mail: mail}
}

func (a *API) Pattern() string { return "/auth" }

func (a *API) Routes() chi.Router {
	r := chi.NewRouter()
	r.Post("/register", a.Register)
	r.Post("/login", a.Login)
	r.Post("/verify/request", a.VerifyRequest)
	r.Post("/verify/confirm", a.VerifyConfirm)
	r.Post("/password/forgot", a.PasswordForgot)
	r.Post("/password/reset", a.PasswordReset)
	return r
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
}

type registerResponse struct {
	User userDTO `json:"user"`
}

type userDTO struct {
	ID            string `json:"id"`
	Email         string `json:"email"`
	EmailVerified bool   `json:"email_verified"`
}

func (a *API) Register(w http.ResponseWriter, r *http.Request) {
	var req credentialsRequest
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}
	if _, err := mail.ParseAddress(req.Email); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "invalid email address")
		return
	}
	if len(req.Password) < 8 {
		httpx.WriteError(w, http.StatusBadRequest, "password must be at least 8 characters")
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
		httpx.WriteError(w, http.StatusInternalServerError, "internal error")
		return
	}

	httpx.WriteJSON(w, http.StatusCreated, registerResponse{User: toUserDTO(user)})
}

func (a *API) Login(w http.ResponseWriter, r *http.Request) {
	var req credentialsRequest
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}

	user, err := a.users.ByEmail(r.Context(), req.Email)
	if errors.Is(err, ErrUserNotFound) {
		// Same response as a bad password: don't leak which emails exist.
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

	a.respondWithToken(w, user, http.StatusOK)
}

func (a *API) VerifyRequest(w http.ResponseWriter, r *http.Request) {
	var req emailRequest
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}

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
		httpx.WriteError(w, http.StatusTooManyRequests, "please wait before requesting another code")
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
	user.EmailVerified = true

	a.respondWithToken(w, user, http.StatusOK)
}

func (a *API) PasswordForgot(w http.ResponseWriter, r *http.Request) {
	var req emailRequest
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}

	user, err := a.users.ByEmail(r.Context(), req.Email)
	if err != nil {
		httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"})
		return
	}

	if a.onCooldown(r.Context(), user.ID, CodePurposeReset) {
		httpx.WriteError(w, http.StatusTooManyRequests, "please wait before requesting another code")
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
	if len(req.NewPassword) < 8 {
		httpx.WriteError(w, http.StatusBadRequest, "password must be at least 8 characters")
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
	if err := a.codes.Create(ctx, user.ID, purpose, code); err != nil {
		return err
	}
	return a.mail.Send(ctx, user.Email, subject, "Your Saecula code: "+code)
}

// onCooldown reports whether the most recent code for userID/purpose was
// created within the resend cooldown window. A user with no active code
// (e.g. already consumed) is never on cooldown.
func (a *API) onCooldown(ctx context.Context, userID string, purpose CodePurpose) bool {
	active, err := a.codes.Active(ctx, userID, purpose)
	if err != nil {
		return false
	}
	return time.Since(active.CreatedAt) < codeResendCooldown
}

func (a *API) respondWithToken(w http.ResponseWriter, user *User, status int) {
	token, expiresAt, err := a.tokens.Issue(user.ID, user.Email)
	if err != nil {
		slog.Error("issue token", "error", err)
		httpx.WriteError(w, http.StatusInternalServerError, "internal error")
		return
	}
	httpx.WriteJSON(w, status, authResponse{
		Token:     token,
		ExpiresAt: expiresAt,
		User:      toUserDTO(user),
	})
}

func toUserDTO(user *User) userDTO {
	return userDTO{ID: user.ID, Email: user.Email, EmailVerified: user.EmailVerified}
}
