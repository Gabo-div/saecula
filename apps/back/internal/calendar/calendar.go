// Package calendar serves the General Roman liturgical calendar: the
// sanctoral cycle (saints — the "santoral") and the temporal cycle (seasons,
// Sundays, solemnities and feasts of the Lord — the "celebrations").
//
// The data is precomputed from romcal at build time (see gen/gen.mjs) and
// embedded, so serving needs neither a database nor a JS runtime. romcal's
// output for a gregorian year is deterministic; regenerate to widen the range.
// The celebrations of our own (own.go) are the only part that lives in the database.
package calendar

import (
	"context"
	"embed"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"
	"strconv"
	"time"

	"github.com/go-chi/chi/v5"

	"saecula/back/internal/httpx"
)

//go:embed data/calendar.en.json data/calendar.es.json data/calendar.la.json
var dataFS embed.FS

// Celebration is one liturgical day entry. A date can carry several (the
// primary celebration first, then optional memorials). Field tags match the
// embedded JSON so the same struct parses the file and serves the response.
type Celebration struct {
	ID         string   `json:"id"`
	Name       string   `json:"name"`
	Rank       string   `json:"rank"`
	RankName   string   `json:"rank_name"`
	Colors     []string `json:"colors"`
	Season     string   `json:"season"`
	SeasonName string   `json:"season_name"`
	HolyDay    bool     `json:"holy_day"`
	Optional   bool     `json:"optional"`
	Sanctoral  bool     `json:"sanctoral"` // true = santoral cycle, false = proper of time
	Titles     []string `json:"titles,omitempty"`
}

// API serves the liturgical calendar. All data lives in memory, keyed by
// language then ISO date.
type API struct {
	byLang map[string]map[string][]Celebration
	// nameByID indexes a celebration's localized name by its stable id, per
	// language — so other modules (e.g. saints) can resolve a romcal day id to
	// its name without re-scanning the calendar.
	nameByID map[string]map[string]string
	// monthByID maps a day id to its feast month (1-12), language-agnostic.
	monthByID map[string]int
	rankNames map[string]map[string]string // by language and rank
	until     string                       // the last day there is
	own       OwnStore                     // nil = only romcal
	now       func() time.Time             // injected clock so "today" is testable
}

// NewAPI parses the embedded calendars once. It fails fast if an embedded
// file is missing or malformed — that is a build error, not a runtime one.
func NewAPI() (*API, error) {
	byLang := make(map[string]map[string][]Celebration, len(langFiles))
	for lang, file := range langFiles {
		raw, err := dataFS.ReadFile(file)
		if err != nil {
			return nil, fmt.Errorf("calendar: read %s: %w", file, err)
		}
		var days map[string][]Celebration
		if err := json.Unmarshal(raw, &days); err != nil {
			return nil, fmt.Errorf("calendar: parse %s: %w", file, err)
		}
		byLang[lang] = days
	}

	nameByID := make(map[string]map[string]string, len(byLang))
	rankNames := make(map[string]map[string]string, len(byLang))
	until := ""
	for lang, days := range byLang {
		names := map[string]string{}
		ranks := map[string]string{}
		for date, cels := range days {
			until = max(until, date)
			for _, c := range cels {
				if _, seen := names[c.ID]; !seen {
					names[c.ID] = c.Name
				}
				ranks[c.Rank] = c.RankName
			}
		}
		nameByID[lang] = names
		rankNames[lang] = ranks
	}

	// Feast month per id, from the ISO date keys ("2024-08-28" → 8). Fixed
	// saints repeat the same date every year, so the first occurrence wins.
	monthByID := map[string]int{}
	for date, cels := range byLang["en"] {
		if len(date) < 7 {
			continue
		}
		m, err := strconv.Atoi(date[5:7])
		if err != nil {
			continue
		}
		for _, c := range cels {
			if _, seen := monthByID[c.ID]; !seen {
				monthByID[c.ID] = m
			}
		}
	}
	return &API{
		byLang: byLang, nameByID: nameByID, monthByID: monthByID,
		rankNames: rankNames, until: until, now: time.Now,
	}, nil
}

// Until is the last day of the calendar.
func (a *API) Until() string { return a.until }

// Days gives the celebrations between two dates, both included, by ISO date.
func (a *API) Days(ctx context.Context, lang string, from, to time.Time) map[string][]Celebration {
	var own map[string]Own
	if a.own != nil {
		var err error
		own, err = a.own.OwnCelebrations(ctx, from.Format(time.DateOnly), to.Format(time.DateOnly))
		if err != nil {
			slog.Warn("calendar: own celebrations left out", "error", err)
		}
	}
	out := map[string][]Celebration{}
	for day := from; !day.After(to); day = day.AddDate(0, 0, 1) {
		date := day.Format(time.DateOnly)
		cels, ok := a.byLang[lang][date]
		if celebration, is := own[date]; is {
			cels, ok = a.withOwn(lang, date, cels, celebration), true
		}
		if ok {
			out[date] = cels
		}
	}
	return out
}

// FeastMonthByID returns the feast month (1-12) for a calendar day id, or
// (0, false) if the id is unknown.
func (a *API) FeastMonthByID(id string) (int, bool) {
	m, ok := a.monthByID[id]
	return m, ok
}

// NameByID returns the localized name for a calendar day id (e.g.
// "augustine_of_hippo_bishop"), or ("", false) if the language or id is unknown.
func (a *API) NameByID(lang, id string) (string, bool) {
	m := a.nameByID[lang]
	if m == nil {
		m = a.nameByID["en"]
	}
	name, ok := m[id]
	return name, ok
}

var langFiles = map[string]string{
	"en": "data/calendar.en.json",
	"es": "data/calendar.es.json",
	"la": "data/calendar.la.json",
}

// Pattern is where the server mounts this API (under the protected group).
func (a *API) Pattern() string { return "/calendar" }

// Routes exposes the calendar endpoints.
func (a *API) Routes() chi.Router {
	r := chi.NewRouter()
	r.Get("/daily", a.Daily)
	r.Get("/year/{year}", a.Year)
	r.Get("/{date}", a.ByDate)
	return r
}

// ---------------------------------------------------------------------------
// GET /api/calendar/daily?lang=          (today)
// GET /api/calendar/{date}?lang=         (date = YYYY-MM-DD)
// GET /api/calendar/year/{year}?lang=    (whole gregorian year)
// ---------------------------------------------------------------------------

type dayResponse struct {
	Date         string        `json:"date"`
	Lang         string        `json:"lang"`
	Celebrations []Celebration `json:"celebrations"`
}

type yearResponse struct {
	Year int                      `json:"year"`
	Lang string                   `json:"lang"`
	Days map[string][]Celebration `json:"days"`
}

func (a *API) Daily(w http.ResponseWriter, r *http.Request) {
	a.serveDay(w, r, a.now().UTC())
}

func (a *API) ByDate(w http.ResponseWriter, r *http.Request) {
	date, err := time.Parse(time.DateOnly, chi.URLParam(r, "date"))
	if err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "date must be YYYY-MM-DD")
		return
	}
	a.serveDay(w, r, date)
}

func (a *API) serveDay(w http.ResponseWriter, r *http.Request, day time.Time) {
	lang := a.lang(r)
	date := day.Format(time.DateOnly)
	// A date outside the precomputed range is not an error — the calendar
	// simply has nothing for it. Return an empty list, never a stub message.
	cels := a.Days(r.Context(), lang, day, day)[date]
	if cels == nil {
		cels = []Celebration{}
	}
	httpx.WriteJSON(w, http.StatusOK, dayResponse{Date: date, Lang: lang, Celebrations: cels})
}

func (a *API) Year(w http.ResponseWriter, r *http.Request) {
	yearStr := chi.URLParam(r, "year")
	year, err := strconv.Atoi(yearStr)
	if err != nil || year < 1 || year > 9999 {
		httpx.WriteError(w, http.StatusBadRequest, "year must be a 4-digit number")
		return
	}
	lang := a.lang(r)
	first := time.Date(year, time.January, 1, 0, 0, 0, 0, time.UTC)
	days := a.Days(r.Context(), lang, first, first.AddDate(1, 0, -1))
	httpx.WriteJSON(w, http.StatusOK, yearResponse{Year: year, Lang: lang, Days: days})
}

// lang resolves the requested language, English when we have no calendar in it.
func (a *API) lang(r *http.Request) string {
	lang := r.URL.Query().Get("lang")
	if _, ok := a.byLang[lang]; ok {
		return lang
	}
	return "en"
}
