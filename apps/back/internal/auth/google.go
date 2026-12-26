package auth

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"strings"

	"cloud.google.com/go/auth/credentials/idtoken"

	"saecula/back/internal/httpx"
)

// GoogleIdentity is what a checked ID token says about its owner.
type GoogleIdentity struct {
	Subject string // the Google account id: it never changes, the address can
	Email   string
	// HostsEmail reports whether Google runs the mailbox (Gmail or Workspace).
	// It checks any other address only once, so its owner may have changed since.
	HostsEmail bool
}

// GoogleVerifier checks an ID token issued to our clients.
type GoogleVerifier interface {
	Verify(ctx context.Context, idToken string) (*GoogleIdentity, error)
}

type googleVerifier struct {
	validator *idtoken.Validator
	clientID  string
}

func NewGoogleVerifier(clientID string) (GoogleVerifier, error) {
	return newGoogleVerifier(clientID, "")
}

func newGoogleVerifier(clientID, certsURL string) (GoogleVerifier, error) {
	if clientID == "" {
		return nil, errors.New("google client id is empty") // the validator would accept any audience
	}
	validator, err := idtoken.NewValidator(&idtoken.ValidatorOptions{RS256CertsURL: certsURL})
	if err != nil {
		return nil, fmt.Errorf("google token validator: %w", err)
	}
	return &googleVerifier{validator: validator, clientID: clientID}, nil
}

func (g *googleVerifier) Verify(ctx context.Context, idToken string) (*GoogleIdentity, error) {
	payload, err := g.validator.Validate(ctx, idToken, g.clientID)
	if err != nil {
		return nil, err
	}
	// The validator leaves the issuer to the caller.
	if payload.Issuer != "accounts.google.com" && payload.Issuer != "https://accounts.google.com" {
		return nil, fmt.Errorf("unexpected issuer %q", payload.Issuer)
	}
	email, _ := payload.Claims["email"].(string)
	verified, _ := payload.Claims["email_verified"].(bool)
	hostedDomain, _ := payload.Claims["hd"].(string)
	email = normalizeEmail(email)
	if payload.Subject == "" || email == "" || !verified {
		return nil, errors.New("token has no verified email")
	}
	return &GoogleIdentity{
		Subject:    payload.Subject,
		Email:      email,
		HostsEmail: hostedDomain != "" || strings.HasSuffix(email, "@gmail.com"),
	}, nil
}

type googleRequest struct {
	IDToken string `json:"id_token"`
}

// Google signs in with a Google ID token, opening the account the first time.
func (a *API) Google(w http.ResponseWriter, r *http.Request) {
	if a.google == nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "google sign-in is not configured")
		return
	}
	var req googleRequest
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}
	identity, err := a.google.Verify(r.Context(), req.IDToken)
	if err != nil {
		slog.Warn("google token refused", "error", err)
		httpx.WriteError(w, http.StatusUnauthorized, "invalid google token")
		return
	}

	user, first, err := a.googleUser(r.Context(), identity)
	if errors.Is(err, ErrEmailTaken) {
		httpx.WriteError(w, http.StatusConflict, "email already registered, sign in with its password")
		return
	}
	if err != nil {
		slog.Error("google sign-in", "error", err)
		httpx.WriteError(w, http.StatusInternalServerError, "internal error")
		return
	}
	a.respondWithToken(w, user, first)
}

// googleUser finds, joins or opens the account of a Google identity, and reports
// whether nobody had been in it before. It returns ErrEmailTaken when the address
// belongs to an account Google cannot vouch for.
func (a *API) googleUser(ctx context.Context, identity *GoogleIdentity) (user *User, first bool, err error) {
	user, err = a.users.ByGoogleSub(ctx, identity.Subject)
	if !errors.Is(err, ErrUserNotFound) {
		return user, false, err
	}
	user, err = a.users.ByEmail(ctx, identity.Email)
	if errors.Is(err, ErrUserNotFound) {
		user, err = a.users.CreateWithGoogle(ctx, identity.Email, identity.Subject)
		return user, true, err
	}
	if err != nil {
		return nil, false, err
	}
	if user.EmailVerified && !identity.HostsEmail {
		return nil, false, ErrEmailTaken
	}
	if err := a.users.LinkGoogle(ctx, user.ID, identity.Subject); err != nil {
		return nil, false, err
	}
	first = !user.EmailVerified
	user.EmailVerified = true
	return user, first, nil
}
