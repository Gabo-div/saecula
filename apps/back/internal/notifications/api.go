package notifications

import (
	"net/http"

	"github.com/go-chi/chi/v5"

	"saecula/back/internal/auth"
	"saecula/back/internal/httpx"
)

// API serves device-token register/unregister (per-user, JWT-protected).
// It does not send anything — see sender.go.
type API struct {
	repo Repository
}

func NewAPI(repo Repository) *API { return &API{repo: repo} }

func (a *API) Pattern() string { return "/notifications" }

func (a *API) Routes() chi.Router {
	r := chi.NewRouter()
	r.Post("/token", a.RegisterToken)
	r.Delete("/token/{token}", a.UnregisterToken)
	return r
}

type tokenRequest struct {
	Token    string `json:"token"`
	Platform string `json:"platform"`
}

func (a *API) RegisterToken(w http.ResponseWriter, r *http.Request) {
	userID, ok := auth.UserIDFromContext(r.Context())
	if !ok {
		httpx.WriteError(w, http.StatusUnauthorized, "unauthenticated")
		return
	}
	var req tokenRequest
	if err := httpx.DecodeJSON(r, &req); err != nil || req.Token == "" {
		httpx.WriteError(w, http.StatusBadRequest, "invalid body")
		return
	}
	if req.Platform != "ios" && req.Platform != "android" {
		httpx.WriteError(w, http.StatusBadRequest, "platform must be ios or android")
		return
	}
	if err := a.repo.RegisterToken(r.Context(), userID, req.Token, req.Platform); err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "register token failed")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func (a *API) UnregisterToken(w http.ResponseWriter, r *http.Request) {
	userID, ok := auth.UserIDFromContext(r.Context())
	if !ok {
		httpx.WriteError(w, http.StatusUnauthorized, "unauthenticated")
		return
	}
	token := chi.URLParam(r, "token")
	if token == "" {
		httpx.WriteError(w, http.StatusBadRequest, "token required")
		return
	}
	if err := a.repo.UnregisterToken(r.Context(), userID, token); err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "unregister token failed")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}
