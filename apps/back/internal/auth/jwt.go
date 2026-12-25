package auth

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/golang-jwt/jwt/v5"

	"saecula/back/internal/httpx"
)

func init() {
	// password_changed_at is a Postgres timestamptz (microsecond precision).
	// jwt's default TimePrecision truncates iat/exp to whole seconds, which
	// would make any token issued in the same wall-clock second as a users
	// row write (registration, password reset) impossible to order correctly
	// against that row's timestamp. Matching precision removes truncation as
	// a source of false rejections; clockSkewGrace (below) separately
	// tolerates real clock drift between this process and Postgres.
	jwt.TimePrecision = time.Microsecond
}

type contextKey string

const (
	ctxKeyUserID contextKey = "saecula.user_id"
	ctxKeyEmail  contextKey = "saecula.email"
)

// clockSkewGrace tolerates drift between the app server's and Postgres's
// clocks when comparing a token's issue time against password_changed_at.
// A token has to be stale by more than this to be rejected — the revocation
// window only weakens by this amount, which is immaterial against the
// threat (a leaked token from before a password change) it defends.
const clockSkewGrace = 2 * time.Second

// Claims is the JWT payload issued at login/registration.
type Claims struct {
	Email string `json:"email"`
	jwt.RegisteredClaims
}

// TokenIssuer creates session tokens. Depend on this (not the concrete
// TokenManager) wherever tokens are only produced.
type TokenIssuer interface {
	Issue(userID, email string) (token string, expiresAt time.Time, err error)
}

// TokenValidator verifies session tokens. The auth middleware depends on
// this interface only.
type TokenValidator interface {
	Validate(tokenString string) (*Claims, error)
}

// PasswordChangeChecker looks up when a user's password last changed, so the
// middleware can reject tokens issued before that moment (password reset
// invalidates every outstanding session).
type PasswordChangeChecker interface {
	PasswordChangedAt(ctx context.Context, userID string) (time.Time, error)
}

// TokenService combines both sides for components that need the full
// lifecycle.
type TokenService interface {
	TokenIssuer
	TokenValidator
}

// TokenManager is the HS256 implementation of TokenService.
type TokenManager struct {
	secret     []byte
	expiration time.Duration
}

var _ TokenService = (*TokenManager)(nil)

func NewTokenManager(secret []byte, expiration time.Duration) *TokenManager {
	return &TokenManager{secret: secret, expiration: expiration}
}

func (tm *TokenManager) Issue(userID, email string) (string, time.Time, error) {
	expiresAt := time.Now().Add(tm.expiration)
	claims := Claims{
		Email: email,
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   userID,
			Issuer:    "saecula-api",
			IssuedAt:  jwt.NewNumericDate(time.Now()),
			ExpiresAt: jwt.NewNumericDate(expiresAt),
		},
	}
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	signed, err := token.SignedString(tm.secret)
	if err != nil {
		return "", time.Time{}, fmt.Errorf("sign token: %w", err)
	}
	return signed, expiresAt, nil
}

func (tm *TokenManager) Validate(tokenString string) (*Claims, error) {
	claims := &Claims{}
	token, err := jwt.ParseWithClaims(tokenString, claims,
		func(t *jwt.Token) (any, error) { return tm.secret, nil },
		jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}),
		jwt.WithIssuer("saecula-api"),
		jwt.WithExpirationRequired(),
	)
	if err != nil {
		return nil, err
	}
	if !token.Valid {
		return nil, fmt.Errorf("invalid token")
	}
	return claims, nil
}

// Middleware returns a chi/net-http middleware that rejects requests
// without a valid Bearer token and injects the authenticated user's ID and
// email into the request context. Both dependencies are interfaces, so
// tests can inject stubs for either.
func Middleware(validator TokenValidator, checker PasswordChangeChecker) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			header := r.Header.Get("Authorization")
			if header == "" {
				httpx.WriteError(w, http.StatusUnauthorized, "missing Authorization header")
				return
			}
			parts := strings.SplitN(header, " ", 2)
			if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") {
				httpx.WriteError(w, http.StatusUnauthorized, "Authorization header must be 'Bearer <token>'")
				return
			}

			claims, err := validator.Validate(parts[1])
			if err != nil {
				httpx.WriteError(w, http.StatusUnauthorized, "invalid or expired token")
				return
			}

			changedAt, err := checker.PasswordChangedAt(r.Context(), claims.Subject)
			if errors.Is(err, ErrUserNotFound) {
				httpx.WriteError(w, http.StatusUnauthorized, "invalid or expired token")
				return
			}
			if err != nil {
				slog.Error("password changed at lookup", "error", err)
				httpx.WriteError(w, http.StatusInternalServerError, "internal error")
				return
			}
			if claims.IssuedAt == nil || claims.IssuedAt.Add(clockSkewGrace).Before(changedAt) {
				httpx.WriteError(w, http.StatusUnauthorized, "invalid or expired token")
				return
			}

			ctx := context.WithValue(r.Context(), ctxKeyUserID, claims.Subject)
			ctx = context.WithValue(ctx, ctxKeyEmail, claims.Email)
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}

// RoleLookup reads a user's current role.
type RoleLookup interface {
	Role(ctx context.Context, userID string) (string, error)
}

// RequireAdmin guards a sub-router mounted behind Middleware. The role is read
// from the database rather than carried in the token, so revoking it takes
// effect on the next request instead of when the token expires.
func RequireAdmin(roles RoleLookup) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			userID, ok := UserIDFromContext(r.Context())
			if !ok {
				httpx.WriteError(w, http.StatusUnauthorized, "unauthenticated")
				return
			}
			role, err := roles.Role(r.Context(), userID)
			if err != nil {
				slog.Error("role lookup", "error", err)
				httpx.WriteError(w, http.StatusInternalServerError, "internal error")
				return
			}
			if role != RoleAdmin {
				httpx.WriteError(w, http.StatusForbidden, "admin role required")
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

// UserIDFromContext returns the authenticated user's ID set by Middleware.
func UserIDFromContext(ctx context.Context) (string, bool) {
	id, ok := ctx.Value(ctxKeyUserID).(string)
	return id, ok
}
