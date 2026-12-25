package auth

import (
	"errors"
	"log/slog"
	"net/http"

	"github.com/go-chi/chi/v5"
	"golang.org/x/crypto/bcrypt"

	"saecula/back/internal/httpx"
)

// AccountAPI serves /api/account: how the signed-in user gets in, and the way
// out. It shares the /auth rate limit because deleting checks a password.
type AccountAPI struct {
	auth *API
}

func NewAccountAPI(auth *API) *AccountAPI { return &AccountAPI{auth: auth} }

func (a *AccountAPI) Pattern() string { return "/account" }

func (a *AccountAPI) Routes() chi.Router {
	r := chi.NewRouter()
	r.Get("/", a.Get)
	r.With(a.auth.throttle).Delete("/", a.Delete)
	return r
}

type accountResponse struct {
	Email       string `json:"email"`
	Role        string `json:"role"`
	HasPassword bool   `json:"has_password"`
	HasGoogle   bool   `json:"has_google"`
}

type deleteAccountRequest struct {
	Password      string `json:"password"`
	GoogleIDToken string `json:"google_id_token"`
}

func (a *AccountAPI) Get(w http.ResponseWriter, r *http.Request) {
	user, ok := a.currentUser(w, r)
	if !ok {
		return
	}
	httpx.WriteJSON(w, http.StatusOK, accountResponse{
		Email: user.Email, Role: user.Role, HasPassword: user.PasswordHash != "", HasGoogle: user.GoogleSub != "",
	})
}

// Delete removes the account and, through the foreign keys, everything in it.
// A session is not enough: it lasts for weeks and this cannot be undone.
func (a *AccountAPI) Delete(w http.ResponseWriter, r *http.Request) {
	var req deleteAccountRequest
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}
	user, ok := a.currentUser(w, r)
	if !ok {
		return
	}
	if !a.proves(r, user, req) {
		httpx.WriteError(w, http.StatusForbidden, "confirm with your password or your Google account")
		return
	}
	if err := a.auth.users.Delete(r.Context(), user.ID); err != nil {
		slog.Error("delete account", "error", err)
		httpx.WriteError(w, http.StatusInternalServerError, "internal error")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func (a *AccountAPI) proves(r *http.Request, user *User, req deleteAccountRequest) bool {
	if req.GoogleIDToken != "" {
		if a.auth.google == nil || user.GoogleSub == "" {
			return false
		}
		identity, err := a.auth.google.Verify(r.Context(), req.GoogleIDToken)
		return err == nil && identity.Subject == user.GoogleSub
	}
	return user.PasswordHash != "" &&
		bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(req.Password)) == nil
}

func (a *AccountAPI) currentUser(w http.ResponseWriter, r *http.Request) (*User, bool) {
	userID, ok := UserIDFromContext(r.Context())
	if !ok {
		httpx.WriteError(w, http.StatusUnauthorized, "unauthenticated")
		return nil, false
	}
	user, err := a.auth.users.ByID(r.Context(), userID)
	if errors.Is(err, ErrUserNotFound) {
		httpx.WriteError(w, http.StatusUnauthorized, "unauthenticated")
		return nil, false
	}
	if err != nil {
		slog.Error("lookup user", "error", err)
		httpx.WriteError(w, http.StatusInternalServerError, "internal error")
		return nil, false
	}
	return user, true
}
