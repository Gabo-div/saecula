package preferences

import (
	"net/http"
	"strings"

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
	httpx.WriteJSON(w, http.StatusOK, buildUserPreferences(rows))
}

type patchRequest struct {
	Notifications *NotificationPrefs `json:"notifications"`
	Theme         *ThemePrefs        `json:"theme"`
	Language      *LanguagePrefs     `json:"language"`
	Reader        *ReaderPrefs       `json:"reader"`
}

// Patch replaces whole namespaces present in the body — never a per-leaf
// merge across namespaces.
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

	upserts := map[string]string{}
	var deletes []string

	if req.Notifications != nil {
		if err := validateNotificationPrefs(*req.Notifications); err != nil {
			httpx.WriteError(w, http.StatusBadRequest, "invalid time format")
			return
		}
		u, d := flattenNotifications(*req.Notifications)
		for k, v := range u {
			upserts[k] = v
		}
		deletes = append(deletes, d...)
	}
	if req.Theme != nil {
		if err := validateThemePrefs(*req.Theme); err != nil {
			httpx.WriteError(w, http.StatusBadRequest, "invalid theme")
			return
		}
		for k, v := range flattenTheme(*req.Theme) {
			upserts[k] = v
		}
	}
	if req.Language != nil {
		if err := validateLanguagePrefs(*req.Language); err != nil {
			httpx.WriteError(w, http.StatusBadRequest, "invalid language")
			return
		}
		for k, v := range flattenLanguage(*req.Language) {
			upserts[k] = v
		}
	}
	if req.Reader != nil {
		if err := validateReaderPrefs(*req.Reader); err != nil {
			httpx.WriteError(w, http.StatusBadRequest, "invalid reader preferences")
			return
		}
		for k, v := range flattenReader(*req.Reader) {
			upserts[k] = v
		}
	}

	if len(upserts) > 0 {
		if err := a.repo.UpsertMany(r.Context(), userID, upserts); err != nil {
			httpx.WriteError(w, http.StatusInternalServerError, "save preferences failed")
			return
		}
	}
	if len(deletes) > 0 {
		if err := a.repo.DeleteKeys(r.Context(), userID, deletes); err != nil {
			httpx.WriteError(w, http.StatusInternalServerError, "save preferences failed")
			return
		}
	}

	rows, err := a.repo.GetAll(r.Context(), userID)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "load preferences failed")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, buildUserPreferences(rows))
}

// buildUserPreferences unflattens every namespace. "notifications" always
// defaults to a meaningful zero value (disabled, no time) even with no rows,
// matching its existing GET contract. The other namespaces are local-first
// on the client (theme/language/reader already have sensible client-side
// defaults) — an empty ThemePrefs{} would be a bogus mode/accent, so they're
// only included once the user has actually saved something server-side.
func buildUserPreferences(rows map[string]string) UserPreferences {
	notifs := unflattenNotifications(rows)
	prefs := UserPreferences{Notifications: &notifs}

	if hasNamespace(rows, "theme.") {
		theme := unflattenTheme(rows)
		prefs.Theme = &theme
	}
	if hasNamespace(rows, "language.") {
		language := unflattenLanguage(rows)
		prefs.Language = &language
	}
	if hasNamespace(rows, "reader.") {
		reader := unflattenReader(rows)
		prefs.Reader = &reader
	}
	return prefs
}

func hasNamespace(rows map[string]string, prefix string) bool {
	for k := range rows {
		if strings.HasPrefix(k, prefix) {
			return true
		}
	}
	return false
}
