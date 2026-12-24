package bible

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

// countingTexts counts the scans of the whole translation store.
type countingTexts struct {
	stubTexts
	counts, translations int
	fail                 bool
}

func (c *countingTexts) ChapterCounts(_ context.Context, lang, translation string) (map[string]int64, error) {
	c.counts++
	if c.fail {
		return nil, errors.New("down")
	}
	if translation == "nope" {
		return map[string]int64{}, nil
	}
	if lang == "en" {
		return map[string]int64{"GEN": 50, "EXO": 40}, nil
	}
	return map[string]int64{"GEN": 50}, nil
}

func (c *countingTexts) Translations(context.Context) ([]Translation, error) {
	c.translations++
	return []Translation{{ID: "cee_2011", LanguageCode: "es", VerseCount: 1}}, nil
}

func TestEditionsAreScannedOnce(t *testing.T) {
	texts := &countingTexts{}
	now := time.Date(2027, 1, 1, 0, 0, 0, 0, time.UTC)
	api := NewAPI(texts)
	api.now = func() time.Time { return now }
	routes := api.Routes()
	status := func(path string) int {
		rec := httptest.NewRecorder()
		routes.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
		return rec.Code
	}
	want := func(what string, got, want int) {
		t.Helper()
		if got != want {
			t.Errorf("%s: %d scans, want %d", what, got, want)
		}
	}

	texts.fail = true
	if got := status("/books?lang=es"); got != http.StatusInternalServerError {
		t.Fatalf("a failed lookup = %d", got)
	}
	texts.fail, texts.counts = false, 0

	status("/books?lang=es")
	status("/books?lang=es")
	want("same language after a failure", texts.counts, 1)
	status("/books?lang=en")
	want("another language", texts.counts, 2)
	status("/books?lang=es&translation=cee_2011")
	status("/books?lang=en&translation=cee_2011")
	want("one edition, whatever the language", texts.counts, 3)

	// Anyone can send any name, so the unknown ones are not kept.
	status("/books?lang=es&translation=nope")
	status("/books?lang=es&translation=nope")
	want("an unknown edition", texts.counts, 5)

	status("/translations")
	status("/translations")
	want("translations", texts.translations, 1)

	now = now.Add(time.Hour)
	status("/books?lang=es")
	status("/translations")
	want("books an hour later", texts.counts, 6)
	want("translations an hour later", texts.translations, 2)
}
