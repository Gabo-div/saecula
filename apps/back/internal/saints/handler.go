// Package saints serves curated saint profiles: basic data from PostgreSQL
// (the saints table), the localized name from romcal (via a NameResolver) or an
// authored fallback, the portrait URL from the image catalog, and the saint's
// works from the concept graph. Feast/date/rank stay in the calendar module.
package saints

import (
	"context"
	"errors"
	"net/http"

	"github.com/go-chi/chi/v5"

	"saecula/back/internal/httpx"
)

// ErrNotFound signals no saint matched the requested key.
var ErrNotFound = errors.New("saint not found")

// ListItem is one row of the explore index. Title is the office/rank that
// follows the name in the romcal entry (e.g. "obispo y doctor de la Iglesia"),
// split off so the client can show it on its own line.
type ListItem struct {
	ID         string `json:"id"`
	Name       string `json:"name"`
	Title      string `json:"title,omitempty"`
	Role       string `json:"role"`
	FeastMonth int    `json:"feast_month,omitempty"` // 1-12; 0 = no feast (non-romcal)
	ImageURL   string `json:"image_url,omitempty"`
}

// Work is one cited work with its localized title.
type Work struct {
	ID    string `json:"id"`
	Title string `json:"title"`
}

// Detail is a full saint profile.
type Detail struct {
	ID       string `json:"id"`
	RomcalID string `json:"romcal_id,omitempty"`
	Name     string `json:"name"`
	Title    string `json:"title,omitempty"`
	Role     string `json:"role"`
	Born     *int32 `json:"born,omitempty"`
	Died     *int32 `json:"died,omitempty"`
	ImageURL string `json:"image_url,omitempty"`
	Works    []Work `json:"works"`
}

// Repository is the saints data source.
type Repository interface {
	List(ctx context.Context, lang string) ([]ListItem, error)
	Get(ctx context.Context, key, lang string) (*Detail, error)
}

type API struct {
	repo Repository
}

func NewAPI(repo Repository) *API { return &API{repo: repo} }

func (a *API) Pattern() string { return "/saints" }

func (a *API) Routes() chi.Router {
	r := chi.NewRouter()
	r.Get("/", a.List)
	r.Get("/{key}", a.Get)
	return r
}

func lang(r *http.Request) string {
	if l := r.URL.Query().Get("lang"); l != "" {
		return l
	}
	return "en"
}

func (a *API) List(w http.ResponseWriter, r *http.Request) {
	items, err := a.repo.List(r.Context(), lang(r))
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "load saints")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"saints": items})
}

func (a *API) Get(w http.ResponseWriter, r *http.Request) {
	detail, err := a.repo.Get(r.Context(), chi.URLParam(r, "key"), lang(r))
	if errors.Is(err, ErrNotFound) {
		httpx.WriteError(w, http.StatusNotFound, "saint not found")
		return
	}
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "load saint")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, detail)
}
