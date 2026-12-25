// Package curation is what the admins use to decide what the app shows each day,
// and to look after the pictures and the saints that it uses.
package curation

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"net/url"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"saecula/back/internal/calendar"
	"saecula/back/internal/httpx"
	"saecula/db/gen"
)

// The panel is in Spanish, and shows the texts as the Spanish edition prints them.
const panelLang = "es"

// Every content language of the app.
var languages = []string{"es", "en", "la"}

const maxField = 300 // characters

var (
	errNotFound = errors.New("not found")
	errExists   = errors.New("it already exists")
	errInUse    = errors.New("it is in use")
)

// Calendar is what the panel needs of the liturgical calendar.
type Calendar interface {
	Days(ctx context.Context, lang string, from, to time.Time) map[string][]calendar.Celebration
	NameByID(lang, id string) (string, bool)
	Until() string
}

// Readings gives the dates that have Mass readings between two ISO dates.
type Readings interface {
	Dates(ctx context.Context, from, to string) ([]string, error)
}

// Bucket keeps the files of the pictures.
type Bucket interface {
	Publish(ctx context.Context, category, id string, original []byte) (variants map[string]string, err error)
	Remove(ctx context.Context, keys ...string) error
}

type Deps struct {
	Pool         *pgxpool.Pool
	Calendar     Calendar
	Readings     Readings
	Bucket       Bucket // nil turns uploads off
	ImageBase    string
	RequireAdmin func(http.Handler) http.Handler
}

// API guards itself with RequireAdmin, like the rest of the panel.
type API struct {
	Deps
	q *gen.Queries
}

func NewAPI(deps Deps) *API {
	return &API{Deps: deps, q: gen.New(deps.Pool)}
}

func (a *API) Pattern() string { return "/curation" }

func (a *API) Routes() chi.Router {
	r := chi.NewRouter()
	r.Use(a.RequireAdmin)
	r.Get("/coverage", a.Coverage)
	r.Get("/days", a.ListDays)
	r.Put("/days/{date}", a.SaveDay)
	r.Get("/pictures", a.ListPictures)
	r.Post("/pictures", a.AddPicture)
	r.Put("/pictures/{id}", a.UpdatePicture)
	r.Delete("/pictures/{id}", a.DeletePicture)
	r.Get("/saints", a.ListSaints)
	r.Post("/saints", a.AddSaint)
	r.Put("/saints/{id}", a.UpdateSaint)
	return r
}

// imageURL is the address of the small copy of a picture, or "" without one.
func (a *API) imageURL(raw []byte) string {
	var variants map[string]string
	if len(raw) == 0 || json.Unmarshal(raw, &variants) != nil {
		return ""
	}
	for _, width := range []string{"600", "1200"} {
		if key := variants[width]; key != "" {
			return a.ImageBase + "/" + key
		}
	}
	return ""
}

func decode(w http.ResponseWriter, r *http.Request, dst any) bool {
	if err := httpx.DecodeJSON(r, dst); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "invalid JSON body")
		return false
	}
	return true
}

func dateParam(w http.ResponseWriter, value, name string) (time.Time, bool) {
	day, err := time.Parse(time.DateOnly, value)
	if err != nil {
		httpx.WriteError(w, http.StatusBadRequest, name+" must be YYYY-MM-DD")
		return time.Time{}, false
	}
	return day, true
}

// filled trims a text and says whether it has something in it and fits.
func filled(text *string) bool {
	*text = strings.TrimSpace(*text)
	return *text != "" && utf8.RuneCountInString(*text) <= maxField
}

// optionalLink trims a link and says whether it is empty or one a browser can follow
// without running it.
func optionalLink(link *string) bool {
	*link = strings.TrimSpace(*link)
	if *link == "" {
		return true
	}
	u, err := url.Parse(*link)
	return err == nil && (u.Scheme == "https" || u.Scheme == "http") && u.Host != "" && len(*link) <= 2000
}

func orNil(text string) *string {
	if text == "" {
		return nil
	}
	return &text
}

func orEmpty(text *string) string {
	if text == nil {
		return ""
	}
	return *text
}

func violates(err error, code string) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == code
}

const (
	uniqueViolation     = "23505"
	foreignKeyViolation = "23503"
)

func fail(w http.ResponseWriter, action string, err error) {
	switch {
	case errors.Is(err, errNotFound):
		httpx.WriteError(w, http.StatusNotFound, err.Error())
	case errors.Is(err, errExists), errors.Is(err, errInUse):
		httpx.WriteError(w, http.StatusConflict, err.Error())
	// Saving a day or a saint only points at a picture.
	case violates(err, foreignKeyViolation):
		httpx.WriteError(w, http.StatusBadRequest, "unknown image_id")
	default:
		slog.Error("curation: "+action, "error", err)
		httpx.WriteError(w, http.StatusInternalServerError, "could not "+action)
	}
}
