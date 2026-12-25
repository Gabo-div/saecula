package scrape

import (
	"archive/zip"
	"bytes"
	"maps"
	"strings"
	"testing"

	"saecula/canon"
	"saecula/cli/internal/model"
)

func parsePsalms(t *testing.T, usfm string) map[int]map[int]string {
	t.Helper()
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	w, err := zw.Create("20-PSAeng-web-c.usfm")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := w.Write([]byte("\\id PSA Test\n\\h Psalms\n" + usfm)); err != nil {
		t.Fatal(err)
	}
	if err := zw.Close(); err != nil {
		t.Fatal(err)
	}
	zr, err := zip.NewReader(bytes.NewReader(buf.Bytes()), int64(buf.Len()))
	if err != nil {
		t.Fatal(err)
	}
	_, chapters, err := parseUSFMBook(zr.File[0])
	if err != nil {
		t.Fatal(err)
	}
	return versesByNumber(t, chapters)
}

func versesByNumber(t *testing.T, chapters []model.ChapterPayload) map[int]map[int]string {
	t.Helper()
	out := map[int]map[int]string{}
	for _, c := range chapters {
		out[c.Number] = map[int]string{}
		for _, v := range c.Verses {
			if _, twice := out[c.Number][v.Number]; twice {
				t.Fatalf("%d:%d twice", c.Number, v.Number)
			}
			out[c.Number][v.Number] = v.Text
		}
	}
	return out
}

func TestParseUSFMPsalmTitles(t *testing.T) {
	cases := []struct {
		name, usfm string
		psalm      int
		want       map[int]string
	}{
		{"no title", "\\c 1\n\\q1\n\\v 1 Blessed is the man", 1,
			map[int]string{1: "Blessed is the man"}},
		{"a title inside verse 1", "\\c 11\n\\d By David.\n\\q1\n\\v 1 In the LORD, I take refuge.", 11,
			map[int]string{1: "In the LORD, I take refuge."}},
		{"a title that is verse 1", "\\c 3\n\\d A Psalm by David.\\f + \\fr 3:0 \\ft note\\f*\n\\q1\n\\v 1 LORD, how my adversaries\n\\q2 have increased!\n\\v 2 Many", 3,
			map[int]string{1: "A Psalm by David.", 2: "LORD, how my adversaries have increased!", 3: "Many"}},
		{"a title that is verses 1 and 2", "\\c 51\n\\d For the Chief Musician. A Psalm by David, when Nathan came to him.\n\\q1\n\\v 1 Have mercy on me, God", 51,
			map[int]string{1: "For the Chief Musician. A Psalm by David,", 2: "when Nathan came to him.", 3: "Have mercy on me, God"}},
		{"the last two verses are one", "\\c 13\n\\d By David.\n\\q1\n\\v 1 How long?\n\\v 5 But I trust.\n\\v 6 I will sing\n\\q2 to the LORD.", 13,
			map[int]string{1: "By David.", 2: "How long?", 6: "But I trust. I will sing to the LORD."}},
		{"the letters of Psalm 119", "\\c 119\n\\d ALEPH\n\\q1\n\\v 8 I will observe.\n\\d BETH\n\\q1\n\\v 9 How can", 119,
			map[int]string{8: "I will observe.", 9: "How can"}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := parsePsalms(t, tc.usfm)[tc.psalm]; !maps.Equal(got, tc.want) {
				t.Fatalf("got %q, want %q", got, tc.want)
			}
		})
	}
}

func biblePsalms(t *testing.T, file string) map[int]map[int]string {
	t.Helper()
	bible, err := model.LoadJSON("../../data/" + file)
	if err != nil {
		t.Fatal(err)
	}
	for _, b := range bible.Books {
		if b.Code == "PSA" {
			return versesByNumber(t, b.Chapters)
		}
	}
	t.Fatalf("no psalms in %s", file)
	return nil
}

// The readings and the saved verses name a psalm's verse by its number, whatever
// the language.
func TestEnglishPsalmsAreNumberedLikeTheSpanish(t *testing.T) {
	en, es := biblePsalms(t, "bible_web_ce.json"), biblePsalms(t, "bible_cee.json")
	for psalm := 1; psalm <= 150; psalm++ {
		for v := range es[psalm] {
			if en[psalm][v] == "" {
				t.Errorf("no English %d:%d", psalm, v)
			}
		}
		if len(en[psalm]) != len(es[psalm]) {
			t.Errorf("Psalm %d: %d verses in English, %d in Spanish", psalm, len(en[psalm]), len(es[psalm]))
		}
	}
	for _, tc := range []struct {
		psalm, verse int
		text         string
	}{
		{13, 6, "But I trust in your loving kindness."},
		{34, 9, "Oh taste and see that the LORD is good."},
		{51, 3, "Have mercy on me, God"},
		{89, 2, "I will sing of the loving kindness of the LORD forever."},
		{119, 105, "Your word is a lamp to my feet"},
	} {
		if got := en[tc.psalm][tc.verse]; !strings.HasPrefix(got, tc.text) {
			t.Errorf("%d:%d = %q, want %q", tc.psalm, tc.verse, got, tc.text)
		}
	}
}

func TestDailyVerseIsNeverAPsalmTitle(t *testing.T) {
	for day := 1; day <= 366; day++ {
		id, _ := canon.Daily(day)
		book, chapter, verse, _ := canon.ParseVerseID(id)
		if book == "PSA" && verse <= titleVerses(chapter) {
			t.Fatalf("%s is the title of the psalm", id)
		}
	}
}
