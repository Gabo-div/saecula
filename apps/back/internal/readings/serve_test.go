package readings

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"slices"
	"testing"
)

type stubDay Day

func (d stubDay) DayReadings(context.Context, string) (*Day, error) {
	day := Day(d)
	return &day, nil
}

type noTexts struct{}

func (noTexts) VerseTexts(context.Context, []string, string, string) (map[string]VerseText, error) {
	return nil, nil
}

func served(t *testing.T, day Day) []string {
	t.Helper()
	rec := httptest.NewRecorder()
	NewAPI(stubDay(day), noTexts{}).Routes().ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/2026-04-05?lang=es", nil))
	var body dayResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("%d %s: %v", rec.Code, rec.Body, err)
	}
	var got []string
	for _, r := range body.Readings {
		s := r.Type + " " + r.Reference
		if r.Alternative {
			s += " alt"
		}
		got = append(got, s)
	}
	return got
}

func TestNumberedReadingsKeepTheOrderOfTheMass(t *testing.T) {
	got := served(t, Day{Readings: []Reading{
		{Position: 1, Type: "reading_i", VerseIDs: []string{"GEN.1.1"}},
		{Position: 2, Type: "responsorial_psalm", VerseIDs: []string{"PSA.104.1"}},
		{Position: 3, Type: "reading_vii", VerseIDs: []string{"EZK.36.16"}},
		{Position: 4, Type: "responsorial_psalm", VerseIDs: []string{"PSA.42.3"}},
		{Position: 5, Type: "alleluia", VerseIDs: []string{"PSA.118.1"}},
		{Position: 6, Type: "gospel", VerseIDs: []string{"JHN.20.1"}},
		{Position: 7, Type: "gospel", VerseIDs: []string{"MAT.28.1"}, Alternative: true},
	}})
	want := []string{
		"reading_i Génesis 1:1", "responsorial_psalm Salmos 104:1", "reading_vii Ezequiel 36:16",
		"responsorial_psalm Salmos 42:3", "gospel Juan 20:1", "gospel Mateo 28:1 alt",
	}
	if !slices.Equal(got, want) {
		t.Fatalf("got  %q\nwant %q", got, want)
	}
}

// Databases seeded before readings were numbered keep working until re-seeded.
func TestUnnumberedReadingsAreSortedByType(t *testing.T) {
	got := served(t, Day{Readings: []Reading{
		{Type: "gospel", VerseIDs: []string{"LUK.1.1"}},
		{Type: "reading_1", VerseIDs: []string{"ISA.1.1"}},
	}})
	if want := []string{"reading_1 Isaías 1:1", "gospel Lucas 1:1"}; !slices.Equal(got, want) {
		t.Fatalf("got %q, want %q", got, want)
	}
}
