// Package saints serves curated saint profiles: basic data from PostgreSQL
// (the saints table), the localized name from romcal (via a NameResolver) or an
// authored fallback, the portrait URL from the image catalog, and the saint's
// works from the concept graph. Feast/date/rank stay in the calendar module.
package saints

import (
	"context"
	"errors"
	"net/http"
	"strconv"
	"strings"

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

// ListParams are the query controls for the saints index.
type ListParams struct {
	Lang   string
	Query  string // name search; when set, month is ignored
	Month  int    // 1-12 feast filter; 0 = any
	Sort   string // "name" (default) | "feast"
	Limit  int
	Offset int
}

// Page is one slice of the index plus the totals the client needs to paginate.
type Page struct {
	Saints  []ListItem `json:"saints"`
	Total   int        `json:"total"`
	Offset  int        `json:"offset"`
	Limit   int        `json:"limit"`
	HasMore bool       `json:"has_more"`
}

// Citations is a catechism paragraph's cited saints and works.
type Citations struct {
	Saints []ListItem `json:"saints"`
	Works  []Work     `json:"works"`
}

// Repository is the saints data source.
type Repository interface {
	List(ctx context.Context, p ListParams) ([]ListItem, int, error)
	Get(ctx context.Context, key, lang string) (*Detail, error)
	RomcalIDs(ctx context.Context) ([]string, error)
	CitationsFor(ctx context.Context, cccNums []int, lang string) (map[int]Citations, error)
}

type API struct {
	repo Repository
}

func NewAPI(repo Repository) *API { return &API{repo: repo} }

func (a *API) Pattern() string { return "/saints" }

func (a *API) Routes() chi.Router {
	r := chi.NewRouter()
	r.Get("/", a.List)
	r.Get("/romcal-ids", a.RomcalIDs)
	r.Get("/citations", a.Citations)
	r.Get("/{key}", a.Get)
	return r
}

// Citations returns the cited saints and works for a set of catechism
// paragraphs (query param ccc="1,8,27"), keyed by paragraph number — so the
// catechism reader can annotate a whole page in one request.
func (a *API) Citations(w http.ResponseWriter, r *http.Request) {
	nums := []int{}
	seen := map[int]bool{}
	for _, part := range strings.Split(r.URL.Query().Get("ccc"), ",") {
		if n, err := strconv.Atoi(strings.TrimSpace(part)); err == nil && n > 0 && !seen[n] {
			seen[n] = true
			nums = append(nums, n)
			if len(nums) >= 200 {
				break
			}
		}
	}
	byNum, err := a.repo.CitationsFor(r.Context(), nums, lang(r))
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "load citations")
		return
	}
	out := make(map[string]Citations, len(byNum))
	for n, cit := range byNum {
		out[strconv.Itoa(n)] = cit
	}
	httpx.WriteJSON(w, http.StatusOK, out)
}

// RomcalIDs returns the calendar day ids that have a saint profile, so the
// santoral can link only real saints (not feasts of the Lord/Mary).
func (a *API) RomcalIDs(w http.ResponseWriter, r *http.Request) {
	ids, err := a.repo.RomcalIDs(r.Context())
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "load saint ids")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"romcal_ids": ids})
}

func lang(r *http.Request) string {
	if l := r.URL.Query().Get("lang"); l != "" {
		return l
	}
	return "en"
}

func (a *API) List(w http.ResponseWriter, r *http.Request) {
	p := ListParams{
		Lang:   lang(r),
		Query:  strings.TrimSpace(r.URL.Query().Get("q")),
		Month:  atoiClamp(r.URL.Query().Get("month"), 0, 0, 12),
		Sort:   r.URL.Query().Get("sort"),
		Limit:  atoiClamp(r.URL.Query().Get("limit"), 20, 1, 50),
		Offset: atoiClamp(r.URL.Query().Get("offset"), 0, 0, 1<<30),
	}
	items, total, err := a.repo.List(r.Context(), p)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "load saints")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, Page{
		Saints:  items,
		Total:   total,
		Offset:  p.Offset,
		Limit:   p.Limit,
		HasMore: p.Offset+len(items) < total,
	})
}

// atoiClamp parses s, falling back to def, then clamps to [min, max].
func atoiClamp(s string, def, min, max int) int {
	n, err := strconv.Atoi(s)
	if err != nil {
		n = def
	}
	if n < min {
		n = min
	}
	if n > max {
		n = max
	}
	return n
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
