package bible

import (
	"context"
	"fmt"
	"testing"
)

// englishTexts prints its verses at another place than their ids.
type englishTexts struct{ stubTexts }

func (*englishTexts) DailyFeature(context.Context, string) (*DailyFeature, error) {
	return &DailyFeature{VerseIDs: []string{"JOL.3.1", "JOL.3.2"}}, nil
}

func (*englishTexts) VerseText(_ context.Context, id, _, _ string) (*Verse, error) {
	return &Verse{EntityID: id, Text: "t", Chapter: 2, Number: map[string]int{"JOL.3.1": 28, "JOL.3.2": 29}[id]}, nil
}

func (*englishTexts) SearchVerses(context.Context, string, string, string, int) ([]SearchHit, error) {
	return []SearchHit{
		{EntityID: "MAL.3.23", Text: "t", Chapter: 4, Number: 5},
		{EntityID: "PSA.51.1", Text: "a title", Chapter: 51, Number: 0},
	}, nil
}

func TestTheVerseOfTheDayHasTheNumbersOfItsEdition(t *testing.T) {
	got := get[dailyResponse](t, &englishTexts{}, "/daily?lang=en&date=2027-01-01")
	if got.Reference != "Joel 2:28-29" || got.Chapter != 2 {
		t.Errorf("%q in chapter %d, want Joel 2:28-29", got.Reference, got.Chapter)
	}
	if got.Verses[0].EntityID != "JOL.3.1" || got.Verses[0].Number != 28 {
		t.Errorf("first verse = %+v", got.Verses[0])
	}
}

func TestSearchHasTheNumbersOfItsEdition(t *testing.T) {
	got := get[struct {
		Results []searchResult `json:"results"`
	}](t, &englishTexts{}, "/search?q=elijah&lang=en").Results
	want := []searchResult{
		{EntityID: "MAL.3.23", BookCode: "MAL", BookName: "Malachi", Chapter: 4, Verse: 5, Reference: "Malachi 4:5", Text: "t"},
		{EntityID: "PSA.51.1", BookCode: "PSA", BookName: "Psalms", Chapter: 51, Verse: 0, Reference: "Psalms 51", Text: "a title"},
	}
	for i := range want {
		if got[i] != want[i] {
			t.Errorf("got  %+v\nwant %+v", got[i], want[i])
		}
	}
}

func (*englishTexts) ChapterVerses(_ context.Context, book string, chapter int, _, _ string) ([]Verse, error) {
	return []Verse{{EntityID: fmt.Sprintf("%s.%d", book, chapter), Chapter: chapter, Number: 1}}, nil
}

// A link knows the id of its verse, not the chapter where each edition has it.
func TestAChapterCanBeAskedForByOneOfItsVerses(t *testing.T) {
	for path, want := range map[string]int{
		"/JOL/3?lang=en&verse=JOL.3.1": 2,
		"/JOL/3?lang=en":               3,
		"/JHN/3?lang=en&verse=JOL.3.1": 3, // of another book
	} {
		if got := get[chapterResponse](t, &englishTexts{}, path); got.Chapter != want {
			t.Errorf("%s = chapter %d, want %d", path, got.Chapter, want)
		}
	}

	if got := get[chapterResponse](t, &stubChapter{}, "/JOL/3?lang=en&verse=JOL.3.1"); got.Chapter != 3 {
		t.Errorf("a verse the edition lacks = chapter %d, want the one in its id", got.Chapter)
	}
}

type stubChapter struct{ englishTexts }

func (*stubChapter) VerseText(context.Context, string, string, string) (*Verse, error) {
	return nil, nil
}

// estherTexts prints the Greek parts with letters.
type estherTexts struct{ stubTexts }

func (*estherTexts) DailyFeature(context.Context, string) (*DailyFeature, error) {
	return &DailyFeature{VerseIDs: []string{"EST.4.112", "EST.4.114"}}, nil
}

func (*estherTexts) VerseText(_ context.Context, id, _, _ string) (*Verse, error) {
	return &Verse{EntityID: id, Text: "t", Chapter: 4, Number: 17, Label: map[string]string{"EST.4.112": "17k", "EST.4.114": "17l"}[id]}, nil
}

func (*estherTexts) SearchVerses(context.Context, string, string, string, int) ([]SearchHit, error) {
	return []SearchHit{{EntityID: "EST.4.112", Text: "t", Chapter: 4, Number: 17, Label: "17k"}}, nil
}

func TestLetteredVersesAreNamedAsPrinted(t *testing.T) {
	daily := get[dailyResponse](t, &estherTexts{}, "/daily?lang=es&date=2027-01-01")
	if daily.Reference != "Ester 4:17k-17l" {
		t.Errorf("daily = %q", daily.Reference)
	}
	found := get[struct {
		Results []searchResult `json:"results"`
	}](t, &estherTexts{}, "/search?q=reina&lang=es").Results
	if len(found) != 1 || found[0].Reference != "Ester 4:17k" {
		t.Errorf("search = %+v", found)
	}
}
