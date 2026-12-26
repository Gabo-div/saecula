package bible

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"saecula/canon"
)

// stubTexts has every verse and no curated days.
type stubTexts struct {
	TextRepository
	searchLang, searchTranslation string
}

func (*stubTexts) DailyFeature(context.Context, string) (*DailyFeature, error) { return nil, nil }

func (*stubTexts) VerseText(_ context.Context, id, _, _ string) (*Verse, error) {
	return &Verse{EntityID: id, Text: "text of " + id}, nil
}

func (*stubTexts) CatechismParagraphs(_ context.Context, numbers []int, _ string) ([]CatechismParagraph, error) {
	out := []CatechismParagraph{}
	for _, n := range numbers {
		out = append(out, CatechismParagraph{Number: n, Text: "p"})
	}
	return out, nil
}

func (s *stubTexts) SearchVerses(_ context.Context, _, lang, translation string, _ int) ([]SearchHit, error) {
	s.searchLang, s.searchTranslation = lang, translation
	return []SearchHit{{EntityID: "JHN.3.16", Text: "t"}}, nil
}

func get[T any](t *testing.T, texts TextRepository, path string) T {
	t.Helper()
	rec := httptest.NewRecorder()
	NewAPI(texts).Routes().ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
	var out T
	if rec.Code != http.StatusOK {
		t.Fatalf("GET %s = %d %s", path, rec.Code, rec.Body)
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
		t.Fatal(err)
	}
	return out
}

// A day nobody curated still gets its own verse and paragraph, the same ones
// `saecula-cli daily --fill` would have written for it.
func TestDailyWithoutACuratedRowRotates(t *testing.T) {
	for day, date := range map[int]string{1: "2027-01-01", 2: "2027-01-02", 365: "2027-12-31"} {
		got := get[dailyResponse](t, &stubTexts{}, "/daily?lang=es&date="+date)
		verse, paragraph := canon.Daily(day)
		if len(got.Verses) != 1 || got.Verses[0].EntityID != verse {
			t.Errorf("%s verses = %+v, want %s", date, got.Verses, verse)
		}
		if len(got.CatechismParagraphs) != 1 || got.CatechismParagraphs[0].Number != paragraph {
			t.Errorf("%s catechism = %+v, want %d", date, got.CatechismParagraphs, paragraph)
		}
	}
}

type verseOnly struct{ stubTexts }

func (*verseOnly) DailyFeature(context.Context, string) (*DailyFeature, error) {
	return &DailyFeature{VerseIDs: []string{"ACT.7.59"}}, nil
}

func (*verseOnly) CatechismParagraphs(context.Context, []int, string) ([]CatechismParagraph, error) {
	return nil, nil
}

func TestDailyWithoutAParagraphSendsAnEmptyList(t *testing.T) {
	got := get[map[string]json.RawMessage](t, &verseOnly{}, "/daily?date=2026-12-26")
	if list := string(got["catechism_paragraphs"]); list != "[]" {
		t.Errorf("catechism_paragraphs = %s, want []", list)
	}
}

func TestSearchStaysInTheReadersLanguage(t *testing.T) {
	texts := &stubTexts{}
	got := get[struct {
		Results []searchResult `json:"results"`
	}](t, texts, "/search?q=mundo&lang=es")
	if texts.searchLang != "es" || texts.searchTranslation != "" {
		t.Errorf("searched lang=%q translation=%q", texts.searchLang, texts.searchTranslation)
	}
	if got.Results[0].Reference != "Juan 3:16" {
		t.Errorf("reference = %q, want the style the readings use", got.Results[0].Reference)
	}
}

func (*stubTexts) BookNames(context.Context, string, string) (map[string]string, error) {
	return nil, nil
}

func (s *stubTexts) ChapterCounts(_ context.Context, lang, translation string) (map[string]int64, error) {
	s.searchLang, s.searchTranslation = lang, translation
	return map[string]int64{"MAL": 3}, nil
}

// Editions divide Joel and Malachi differently, so the number of chapters is
// the edition's, not the highest one loaded.
func TestBooksCountTheChaptersOfTheEdition(t *testing.T) {
	texts := &stubTexts{}
	got := get[struct {
		Books []bookResponse `json:"books"`
	}](t, texts, "/books?lang=es&translation=cee_2011")
	if len(got.Books) != 1 || got.Books[0].Code != "MAL" || got.Books[0].Chapters != 3 {
		t.Fatalf("books = %+v", got.Books)
	}
	if texts.searchLang != "es" || texts.searchTranslation != "cee_2011" {
		t.Fatalf("counted lang=%q translation=%q", texts.searchLang, texts.searchTranslation)
	}
}
