package readings

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

// The third chapter of Joel is the end of the second one in English.
type englishTexts struct{}

func (englishTexts) VerseTexts(context.Context, []string, string, string) (map[string]VerseText, error) {
	return map[string]VerseText{
		"JOL.2.27": {EntityID: "JOL.2.27", Text: "a", Chapter: 2, Number: 27},
		"JOL.3.1":  {EntityID: "JOL.3.1", Text: "b", Chapter: 2, Number: 28},
		"JOL.3.2":  {EntityID: "JOL.3.2", Text: "c", Chapter: 2, Number: 29},
	}, nil
}

func TestReadingsHaveTheNumbersOfTheirEdition(t *testing.T) {
	day := Day{Readings: []Reading{{Position: 1, Type: "reading_1", VerseIDs: []string{"JOL.2.27", "JOL.3.1", "JOL.3.2", "JOL.4.1"}}}}
	rec := httptest.NewRecorder()
	NewAPI(stubDay(day), englishTexts{}).Routes().ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/2026-05-23?lang=en", nil))
	var body dayResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	got := body.Readings[0]
	// The edition lacks the last verse, which keeps the place in its id.
	if got.Reference != "Joel 2:27-29; 4:1" {
		t.Errorf("reference = %q", got.Reference)
	}
	if v := got.Verses[1]; v.EntityID != "JOL.3.1" || v.Chapter != 2 || v.Number != 28 {
		t.Errorf("second verse = %+v", v)
	}
}

// The Latin prayer of Esther, whose letters are not in the order of the ids.
type estherTexts struct{}

func (estherTexts) VerseTexts(context.Context, []string, string, string) (map[string]VerseText, error) {
	texts := map[string]VerseText{}
	for i, v := range []struct{ id, label string }{
		{"EST.4.112", "17n"}, {"EST.4.154", "17p"}, {"EST.4.114", "17q"}, {"EST.4.116", "17aa"}, {"EST.4.162", "17bb"},
	} {
		texts[v.id] = VerseText{EntityID: v.id, Text: v.label, Chapter: 4, Number: 17, Label: v.label, Position: i + 1}
	}
	return texts, nil
}

func TestLetteredReadingsFollowTheirEdition(t *testing.T) {
	day := Day{Readings: []Reading{{Position: 1, Type: "reading_1", VerseIDs: []string{
		"EST.4.112", "EST.4.114", "EST.4.115", "EST.4.116", "EST.4.154", "EST.4.162"}}}}
	rec := httptest.NewRecorder()
	NewAPI(stubDay(day), estherTexts{}).Routes().ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/2027-02-18?lang=la", nil))
	var body dayResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	got := body.Readings[0]
	labels := ""
	for _, v := range got.Verses {
		labels += v.Label + " "
	}
	// EST.4.115 is printed by other editions only.
	if labels != "17n 17p 17q 17aa 17bb " || got.Reference != "Esther 4:17n, 17p-17q, 17aa-17bb" {
		t.Errorf("%q, %q", labels, got.Reference)
	}
}
