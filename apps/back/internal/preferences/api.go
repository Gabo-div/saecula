package preferences

import (
	"net/http"

	"github.com/go-chi/chi/v5"

	"saecula/back/internal/auth"
	"saecula/back/internal/httpx"
)

// API serves GET/PATCH /api/preferences (per-user, JWT-protected).
type API struct {
	repo Repository
}

func NewAPI(repo Repository) *API { return &API{repo: repo} }

func (a *API) Pattern() string { return "/preferences" }

func (a *API) Routes() chi.Router {
	r := chi.NewRouter()
	r.Get("/", a.Get)
	r.Patch("/", a.Patch)
	return r
}

func (a *API) Get(w http.ResponseWriter, r *http.Request) {
	userID, ok := auth.UserIDFromContext(r.Context())
	if !ok {
		httpx.WriteError(w, http.StatusUnauthorized, "unauthenticated")
		return
	}
	rows, err := a.repo.GetAll(r.Context(), userID)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "load preferences failed")
		return
	}
	notifs := unflattenNotifications(rows)
	httpx.WriteJSON(w, http.StatusOK, UserPreferences{Notifications: &notifs})
}

type patchRequest struct {
	Notifications *NotificationPrefs `json:"notifications"`
}

// Patch replaces whole namespaces present in the body — never a per-leaf
// merge across namespaces. Only "notifications" exists today.
func (a *API) Patch(w http.ResponseWriter, r *http.Request) {
	userID, ok := auth.UserIDFromContext(r.Context())
	if !ok {
		httpx.WriteError(w, http.StatusUnauthorized, "unauthenticated")
		return
	}
	var req patchRequest
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "invalid body")
		return
	}
	if req.Notifications != nil {
		if err := validateNotificationPrefs(*req.Notifications); err != nil {
			httpx.WriteError(w, http.StatusBadRequest, "invalid time format")
			return
		}
		upserts, deletes := flattenNotifications(*req.Notifications)
		if err := a.repo.UpsertMany(r.Context(), userID, upserts); err != nil {
			httpx.WriteError(w, http.StatusInternalServerError, "save preferences failed")
			return
		}
		if len(deletes) > 0 {
			if err := a.repo.DeleteKeys(r.Context(), userID, deletes); err != nil {
				httpx.WriteError(w, http.StatusInternalServerError, "save preferences failed")
				return
			}
		}
	}
	rows, err := a.repo.GetAll(r.Context(), userID)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "load preferences failed")
		return
	}
	notifs := unflattenNotifications(rows)
	httpx.WriteJSON(w, http.StatusOK, UserPreferences{Notifications: &notifs})
}
