package mcptools

import (
	"context"
	"slices"
	"testing"

	"saecula/back/internal/bible"
)

type psalm51 struct{ ScriptureRepo }

func (psalm51) ChapterVerses(context.Context, string, int, string, string) ([]bible.Verse, error) {
	return []bible.Verse{
		{EntityID: "PSA.51.1", Text: "title", Chapter: 51, Number: 0},
		{EntityID: "PSA.51.3", Text: "Have mercy", Chapter: 51, Number: 1},
		{EntityID: "PSA.51.4", Text: "Wash me", Chapter: 51, Number: 2},
	}, nil
}

func (psalm51) SearchVerses(context.Context, string, string, string, int) ([]bible.SearchHit, error) {
	return []bible.SearchHit{{EntityID: "PSA.51.3", Text: "Have mercy", Chapter: 51, Number: 1}}, nil
}

// The model asks with the numbers of the edition and cites with the ids, and the
// app needs both to label the citation.
func TestVersesHaveTheirIDAndTheirPrintedPlace(t *testing.T) {
	d := Deps{Scripture: psalm51{}}
	mercy := verseOut{EntityID: "PSA.51.3", Chapter: 51, Number: 1, Text: "Have mercy"}

	got, err := d.getVerses(tc(), getVersesIn{Book: "psa", Chapter: 51, VerseFrom: 1, VerseTo: 1, Lang: "en"})
	if want := []verseOut{mercy}; err != nil || !slices.Equal(got, want) {
		t.Errorf("getVerses = %+v, %v, want %+v", got, err, want)
	}
	got, err = d.searchScripture(tc(), searchScriptureIn{Query: "mercy"})
	if want := []verseOut{mercy}; err != nil || !slices.Equal(got, want) {
		t.Errorf("searchScripture = %+v, %v, want %+v", got, err, want)
	}
}

type esther4 struct{ ScriptureRepo }

func (esther4) ChapterVerses(context.Context, string, int, string, string) ([]bible.Verse, error) {
	return []bible.Verse{{EntityID: "EST.4.112", Text: "Y la reina Ester", Chapter: 4, Number: 17, Label: "17k"}}, nil
}

func TestLetteredVersesHaveTheirLabel(t *testing.T) {
	got, err := Deps{Scripture: esther4{}}.getVerses(tc(), getVersesIn{Book: "EST", Chapter: 4, Lang: "es"})
	want := []verseOut{{EntityID: "EST.4.112", Chapter: 4, Number: 17, Label: "17k", Text: "Y la reina Ester"}}
	if err != nil || !slices.Equal(got, want) {
		t.Errorf("getVerses = %+v, %v, want %+v", got, err, want)
	}
}
