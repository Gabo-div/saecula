package curation

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"slices"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"

	"saecula/back/internal/calendar"
	"saecula/back/internal/httpx"
	"saecula/canon"
	"saecula/db/gen"
)

const (
	maxDays       = 62
	maxVerses     = 30
	maxParagraphs = 5
)

var (
	ranks  = []string{"SOLEMNITY", "FEAST", "MEMORIAL"}
	colors = []string{"WHITE", "RED", "GREEN", "PURPLE", "ROSE", "BLACK"}
)

type paragraph struct {
	Number int    `json:"number"`
	Text   string `json:"text"`
}

// day is what the app shows on a date. Curated is false when nobody chose it and the
// verse and the paragraph come from the built-in rotation.
type day struct {
	Date           string                 `json:"date"`
	Curated        bool                   `json:"curated"`
	VerseIDs       []string               `json:"verse_ids"`
	Reference      string                 `json:"reference"`
	Text           string                 `json:"text"`
	Paragraphs     []paragraph            `json:"paragraphs"`
	ImageID        string                 `json:"image_id"`
	ImageURL       string                 `json:"image_url"`
	Celebrations   []calendar.Celebration `json:"celebrations"`
	OwnCelebration *calendar.Own          `json:"own_celebration"`
}

// GET /api/curation/days?from=&to=
func (a *API) ListDays(w http.ResponseWriter, r *http.Request) {
	from, ok := dateParam(w, r.URL.Query().Get("from"), "from")
	if !ok {
		return
	}
	to, ok := dateParam(w, r.URL.Query().Get("to"), "to")
	if !ok {
		return
	}
	if n := to.Sub(from).Hours()/24 + 1; n < 1 || n > maxDays {
		httpx.WriteError(w, http.StatusBadRequest, fmt.Sprintf("ask for 1 to %d days", maxDays))
		return
	}
	days, err := a.days(r.Context(), from, to)
	if err != nil {
		fail(w, "read the days", err)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"days": days})
}

func (a *API) days(ctx context.Context, from, to time.Time) ([]day, error) {
	rows, err := a.q.CuratedDays(ctx, gen.CuratedDaysParams{FirstDay: from, LastDay: to})
	if err != nil {
		return nil, err
	}
	curated := make(map[string]gen.CuratedDaysRow, len(rows))
	for _, row := range rows {
		if len(row.VerseIds) > 0 {
			curated[row.FeatureDate.Format(time.DateOnly)] = row
		}
	}
	own, err := calendar.NewPostgresOwnStore(a.Pool).OwnCelebrations(ctx, from.Format(time.DateOnly), to.Format(time.DateOnly))
	if err != nil {
		return nil, err
	}
	celebrations := a.Calendar.Days(ctx, panelLang, from, to)

	var days []day
	var verses []string
	var numbers []int32
	for d := from; !d.After(to); d = d.AddDate(0, 0, 1) {
		date := d.Format(time.DateOnly)
		one := day{Date: date, Celebrations: celebrations[date]}
		if one.Celebrations == nil {
			one.Celebrations = []calendar.Celebration{}
		}
		if celebration, ok := own[date]; ok {
			one.OwnCelebration = &celebration
		}
		row, ok := curated[date]
		if !ok {
			verse, number := canon.Daily(d.YearDay())
			row = gen.CuratedDaysRow{VerseIds: []string{verse}, CatechismNumbers: []int32{int32(number)}}
		}
		one.Curated = ok
		one.VerseIDs = row.VerseIds
		one.ImageID = orEmpty(row.ImageAssetID)
		one.ImageURL = a.imageURL(row.Variants)
		one.Paragraphs = make([]paragraph, len(row.CatechismNumbers))
		for i, n := range row.CatechismNumbers {
			one.Paragraphs[i].Number = int(n)
		}
		verses = append(verses, row.VerseIds...)
		numbers = append(numbers, row.CatechismNumbers...)
		days = append(days, one)
	}
	return days, a.fillTexts(ctx, days, verses, numbers)
}

// fillTexts puts the words of the verses and paragraphs in the days.
func (a *API) fillTexts(ctx context.Context, days []day, verses []string, numbers []int32) error {
	verseRows, err := a.q.ReadingsVerseTexts(ctx, gen.ReadingsVerseTextsParams{EntityIds: verses, Lang: panelLang})
	if err != nil {
		return err
	}
	texts := make(map[string]gen.ReadingsVerseTextsRow, len(verseRows))
	for _, row := range verseRows {
		texts[row.EntityID] = row
	}
	paragraphRows, err := a.q.CatechismParagraphsByNumbers(ctx, gen.CatechismParagraphsByNumbersParams{LanguageCode: panelLang, Column2: numbers})
	if err != nil {
		return err
	}
	paragraphs := make(map[int]string, len(paragraphRows))
	for _, row := range paragraphRows {
		paragraphs[int(row.Num)] = row.RawContent
	}

	for i := range days {
		d := &days[i]
		for j := range d.Paragraphs {
			d.Paragraphs[j].Text = paragraphs[d.Paragraphs[j].Number]
		}
		d.Reference = strings.Join(d.VerseIDs, ", ")
		var words []string
		for _, id := range d.VerseIDs {
			if text, ok := texts[id]; ok {
				words = append(words, text.RawContent)
			}
		}
		d.Text = strings.Join(words, " ")

		code, _, _ := strings.Cut(d.VerseIDs[0], ".")
		book, known := canon.ByCode(code)
		first, ok := texts[d.VerseIDs[0]]
		last, okLast := texts[d.VerseIDs[len(d.VerseIDs)-1]]
		if known && ok && okLast {
			d.Reference = book.PrintedReference(panelLang, int(first.Chapter),
				canon.Label(int(first.Verse), first.Label), canon.Label(int(last.Verse), last.Label))
		}
	}
	return nil
}

type dayEdit struct {
	VerseIDs         []string      `json:"verse_ids"`
	CatechismNumbers []int32       `json:"catechism_numbers"`
	ImageID          string        `json:"image_id"`
	OwnCelebration   *calendar.Own `json:"own_celebration"`
}

// problem says what is wrong with an edit, or "".
func (e *dayEdit) problem() string {
	if len(e.VerseIDs) == 0 && (len(e.CatechismNumbers) > 0 || e.ImageID != "") {
		return "a day with a paragraph or a picture needs a verse"
	}
	if len(e.VerseIDs) > maxVerses || len(e.CatechismNumbers) > maxParagraphs {
		return fmt.Sprintf("a day takes up to %d verses and %d paragraphs", maxVerses, maxParagraphs)
	}
	for _, id := range e.VerseIDs {
		book, _, _, ok := canon.ParseVerseID(id)
		if _, known := canon.ByCode(book); !ok || !known {
			return id + " is not a verse"
		}
		if !strings.HasPrefix(e.VerseIDs[0], book+".") {
			return "the verses must be of one book"
		}
	}
	if own := e.OwnCelebration; own != nil {
		names := map[string]string{}
		for _, lang := range languages {
			name := own.Names[lang]
			if !filled(&name) {
				return "a celebration needs a name in every language"
			}
			names[lang] = name
		}
		own.Names = names
		if !slices.Contains(ranks, own.Rank) || !slices.Contains(colors, own.Color) {
			return "unknown rank or color"
		}
	}
	return ""
}

// PUT /api/curation/days/{date}
//
// The day is saved whole. Without a verse it goes back to the built-in rotation.
func (a *API) SaveDay(w http.ResponseWriter, r *http.Request) {
	date, ok := dateParam(w, chi.URLParam(r, "date"), "date")
	if !ok {
		return
	}
	var edit dayEdit
	if !decode(w, r, &edit) {
		return
	}
	if problem := edit.problem(); problem != "" {
		httpx.WriteError(w, http.StatusBadRequest, problem)
		return
	}

	ids := slices.Clone(edit.VerseIDs)
	for _, n := range edit.CatechismNumbers {
		ids = append(ids, fmt.Sprintf("CCC.%d", n))
	}
	missing, err := a.q.EntitiesWithoutEveryLanguage(r.Context(), gen.EntitiesWithoutEveryLanguageParams{
		Ids: ids, Languages: int32(len(languages)),
	})
	if err != nil {
		fail(w, "check the texts", err)
		return
	}
	if len(missing) > 0 {
		httpx.WriteError(w, http.StatusUnprocessableEntity, "not in every language: "+strings.Join(missing, ", "))
		return
	}

	if err := a.saveDay(r.Context(), date, edit); err != nil {
		fail(w, "save the day", err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (a *API) saveDay(ctx context.Context, date time.Time, edit dayEdit) error {
	tx, err := a.Pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	q := a.q.WithTx(tx)

	if len(edit.VerseIDs) == 0 {
		err = q.DeleteCuratedDay(ctx, date)
	} else {
		err = q.SaveCuratedDay(ctx, gen.SaveCuratedDayParams{
			FeatureDate: date, VerseIds: edit.VerseIDs, CatechismNumbers: edit.CatechismNumbers, ImageAssetID: orNil(edit.ImageID),
		})
	}
	if err != nil {
		return err
	}

	if own := edit.OwnCelebration; own == nil {
		err = q.DeleteOwnCelebration(ctx, date)
	} else {
		var names []byte
		if names, err = json.Marshal(own.Names); err != nil {
			return err
		}
		err = q.SaveOwnCelebration(ctx, gen.SaveOwnCelebrationParams{FeatureDate: date, Names: names, Rank: own.Rank, Color: own.Color})
	}
	if err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// GET /api/curation/coverage?from=
//
// Coverage lists the days of the next twelve months that have each kind of content.
func (a *API) Coverage(w http.ResponseWriter, r *http.Request) {
	from, ok := dateParam(w, r.URL.Query().Get("from"), "from")
	if !ok {
		return
	}
	to := from.AddDate(1, 0, -1)
	rows, err := a.q.CuratedDays(r.Context(), gen.CuratedDaysParams{FirstDay: from, LastDay: to})
	if err != nil {
		fail(w, "read the days", err)
		return
	}
	curated, pictures := []string{}, []string{}
	for _, row := range rows {
		date := row.FeatureDate.Format(time.DateOnly)
		curated = append(curated, date)
		if row.ImageAssetID != nil {
			pictures = append(pictures, date)
		}
	}
	readings, err := a.Readings.Dates(r.Context(), from.Format(time.DateOnly), to.Format(time.DateOnly))
	if err != nil {
		fail(w, "read the readings", err)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{
		"from": from.Format(time.DateOnly), "to": to.Format(time.DateOnly),
		"curated": curated, "pictures": pictures, "readings": readings,
		"calendar_until": a.Calendar.Until(),
	})
}
