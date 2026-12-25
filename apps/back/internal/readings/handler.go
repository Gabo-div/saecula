package readings

import (
	"fmt"
	"log/slog"
	"net/http"
	"slices"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"

	"saecula/back/internal/httpx"
	"saecula/canon"
)

// API serves the daily Mass readings: verse references and localized text
// for a liturgical day.
type API struct {
	graph GraphRepository
	texts TextRepository
	now   func() time.Time // injected clock so "today" is testable
}

func NewAPI(graph GraphRepository, texts TextRepository) *API {
	return &API{graph: graph, texts: texts, now: time.Now}
}

// Pattern is where the server mounts this API (under the protected group).
func (a *API) Pattern() string { return "/readings" }

// Routes exposes the readings endpoints.
func (a *API) Routes() chi.Router {
	r := chi.NewRouter()
	r.Get("/daily", a.Daily)
	r.Get("/{date}", a.ByDate)
	return r
}

// ---------------------------------------------------------------------------
// GET /api/readings/daily?lang=&translation=  (today)
// GET /api/readings/{date}?lang=&translation=  (date = YYYY-MM-DD)
// ---------------------------------------------------------------------------

type verseResponse struct {
	EntityID string `json:"entity_id"`
	BookCode string `json:"book_code"`
	Chapter  int    `json:"chapter"`
	Number   int    `json:"number"`
	Label    string `json:"label,omitempty"` // what is printed, when it is more than the number: "17a"
	Text     string `json:"text,omitempty"`
}

type readingResponse struct {
	Type        string          `json:"type"`
	Reference   string          `json:"reference"`
	Alternative bool            `json:"alternative,omitempty"` // an option for the reading before it
	Verses      []verseResponse `json:"verses"`
}

type dayResponse struct {
	Date       string            `json:"date"`
	Title      string            `json:"title,omitempty"`
	Lectionary string            `json:"lectionary,omitempty"`
	Lang       string            `json:"lang"`
	Readings   []readingResponse `json:"readings"`
}

func (a *API) Daily(w http.ResponseWriter, r *http.Request) {
	a.serve(w, r, a.now().UTC().Format("2006-01-02"))
}

func (a *API) ByDate(w http.ResponseWriter, r *http.Request) {
	date := chi.URLParam(r, "date")
	if _, err := time.Parse("2006-01-02", date); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "date must be YYYY-MM-DD")
		return
	}
	a.serve(w, r, date)
}

func (a *API) serve(w http.ResponseWriter, r *http.Request, date string) {
	lang := httpx.Lang(r)
	translation := r.URL.Query().Get("translation")

	day, err := a.graph.DayReadings(r.Context(), date)
	if err != nil {
		slog.Error("readings: day lookup", "error", err, "date", date)
		httpx.WriteError(w, http.StatusInternalServerError, "graph query failed")
		return
	}
	if day == nil {
		httpx.WriteError(w, http.StatusNotFound, fmt.Sprintf("no readings seeded for %s", date))
		return
	}

	// One batched text lookup for every verse across every reading.
	var allIDs []string
	for _, rd := range day.Readings {
		allIDs = append(allIDs, rd.VerseIDs...)
	}
	texts, err := a.texts.VerseTexts(r.Context(), allIDs, lang, translation)
	if err != nil {
		slog.Error("readings: verse texts", "error", err, "date", date)
		httpx.WriteError(w, http.StatusInternalServerError, "text lookup failed")
		return
	}

	numbered := false
	readings := make([]readingResponse, 0, len(day.Readings))
	for _, rd := range day.Readings {
		if isAcclamation(rd.Type) {
			continue // the gospel acclamation (Alleluia) is not served
		}
		verses := make([]verseResponse, 0, len(rd.VerseIDs))
		for _, id := range rd.VerseIDs {
			book, chapter, number, _ := canon.ParseVerseID(id)
			v := verseResponse{EntityID: id, BookCode: book, Chapter: chapter, Number: number}
			if t, ok := texts[id]; ok {
				v.Text, v.Chapter, v.Number, v.Label = t.Text, t.Chapter, t.Number, t.Label
			} else if len(texts) > 0 && canon.Lettered(id) {
				continue // each edition divides the Greek parts of Esther in its own way
			}
			verses = append(verses, v)
		}
		slices.SortStableFunc(verses, func(a, b verseResponse) int {
			at, bt := texts[a.EntityID].Position, texts[b.EntityID].Position
			if a.Chapter != b.Chapter || at == 0 || bt == 0 {
				return 0
			}
			return at - bt
		})
		printed := make([]string, len(verses))
		for i, v := range verses {
			printed[i] = fmt.Sprintf("%s.%d.%s", v.BookCode, v.Chapter, canon.Label(v.Number, v.Label))
		}
		readings = append(readings, readingResponse{
			Type:        rd.Type,
			Reference:   buildReference(printed, lang),
			Alternative: rd.Alternative,
			Verses:      verses,
		})
		numbered = numbered || rd.Position > 0
	}
	if !numbered {
		sortReadings(readings)
	}

	httpx.WriteJSON(w, http.StatusOK, dayResponse{
		Date:       day.Date,
		Title:      day.Title,
		Lectionary: day.Lectionary,
		Lang:       lang,
		Readings:   readings,
	})
}

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

// buildReference reconstructs a human citation from ordered verses, written as
// BOOK.CHAPTER.LABEL as the edition prints them, collapsing consecutive verses into
// ranges: [WIS.12.13, WIS.12.16, WIS.12.17, WIS.12.18, WIS.12.19] → "Wisdom 12:13,
// 16-19".
func buildReference(ids []string, lang string) string {
	if len(ids) == 0 {
		return ""
	}
	name, _, _ := strings.Cut(ids[0], ".")
	if b, ok := canon.ByCode(name); ok {
		name = b.Name(lang)
	}

	var chapters []string // "12:13, 16-19" per chapter, in order
	curChapter := ""
	var parts []string
	rangeStart, rangeEnd := "", ""

	flushRange := func() {
		if rangeStart == "" {
			return
		}
		if rangeStart == rangeEnd {
			parts = append(parts, rangeStart)
		} else {
			parts = append(parts, rangeStart+"-"+rangeEnd)
		}
		rangeStart, rangeEnd = "", ""
	}
	flushChapter := func() {
		flushRange()
		if len(parts) > 0 {
			chapters = append(chapters, curChapter+":"+strings.Join(parts, ", "))
		}
		parts = nil
	}

	for _, id := range ids {
		place := strings.SplitN(id, ".", 3)
		chapter, label := place[1], place[2]
		if chapter != curChapter {
			flushChapter()
			curChapter = chapter
		}
		if label == "" {
			continue // the title of a psalm
		}
		if rangeStart != "" && consecutive(rangeEnd, label) {
			rangeEnd = label
			continue
		}
		flushRange()
		rangeStart, rangeEnd = label, label
	}
	flushChapter()

	return strings.TrimSpace(name + " " + strings.Join(chapters, "; "))
}

// consecutive tells whether nothing is printed between two verses: 16 and 17, or 17a
// and 17b.
func consecutive(label, next string) bool {
	number, letter := verseLetter(label)
	nextNumber, nextLetter := verseLetter(next)
	if letter == 0 && nextLetter == 0 {
		return nextNumber == number+1
	}
	return nextNumber == number && nextLetter == letter+1
}

// verseLetter reads "17aa" as verse 17 and its letter 25. The editions of Esther use
// neither j nor w.
func verseLetter(label string) (number, letter int) {
	const letters = "abcdefghiklmnopqrstuvxyz"
	digits := strings.TrimRight(label, letters)
	number, _ = strconv.Atoi(digits)
	if s := label[len(digits):]; s != "" {
		letter = (len(s)-1)*len(letters) + strings.Index(letters, s[:1]) + 1
	}
	return number, letter
}

// readingOrder ranks reading types into the sequence a Mass proclaims them, for
// days seeded without positions;
// unknown types sort last, alphabetically.
var readingOrder = map[string]int{
	"reading_1":          0,
	"reading_i":          0,
	"responsorial_psalm": 1,
	"psalm":              1,
	"reading_2":          2,
	"reading_ii":         2,
	"sequence":           3,
	"gospel":             5,
}

// isAcclamation reports whether a reading type is the gospel acclamation
// (Alleluia / Verse before the Gospel), which the app does not serve.
func isAcclamation(t string) bool {
	switch t {
	case "alleluia", "gospel_acclamation", "verse_before_the_gospel":
		return true
	}
	return false
}

func sortReadings(readings []readingResponse) {
	rank := func(t string) int {
		if r, ok := readingOrder[t]; ok {
			return r
		}
		return 100
	}
	sort.SliceStable(readings, func(i, j int) bool {
		ri, rj := rank(readings[i].Type), rank(readings[j].Type)
		if ri != rj {
			return ri < rj
		}
		return readings[i].Type < readings[j].Type
	})
}
