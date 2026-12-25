package scrape

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"fmt"
	"regexp"
	"slices"
	"strings"
	"testing"

	"saecula/cli/internal/model"
)

func parseBook(t *testing.T, usfm string) []model.ChapterPayload {
	t.Helper()
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	w, err := zw.Create("book.usfm")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := w.Write([]byte(usfm)); err != nil {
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
	return chapters
}

// place reads where the edition prints a verse: its own number, unless the
// metadata has another one.
func place(t *testing.T, chapter int, v model.Verse) (int, int) {
	t.Helper()
	if v.Metadata == nil {
		return chapter, v.Number
	}
	var printed struct{ Chapter, Verse *int }
	if err := json.Unmarshal(v.Metadata, &printed); err != nil || printed.Chapter == nil || printed.Verse == nil {
		t.Fatalf("%d:%d metadata %s: %v", chapter, v.Number, v.Metadata, err)
	}
	return *printed.Chapter, *printed.Verse
}

// "2:28 is 3:1 In those days", for every verse.
func numbered(t *testing.T, chapters []model.ChapterPayload) []string {
	t.Helper()
	var out []string
	for _, c := range chapters {
		for _, v := range c.Verses {
			pc, pv := place(t, c.Number, v)
			out = append(out, fmt.Sprintf("%d:%d is %d:%d %s", pc, pv, c.Number, v.Number, v.Text))
		}
	}
	return out
}

func TestParseUSFMKeepsThePrintedNumbers(t *testing.T) {
	cases := []struct {
		name, usfm string
		want       []string
	}{
		{"the same numbers", "\\id JHN\n\\c 3\n\\v 16 For God", []string{"3:16 is 3:16 For God"}},
		{"a chapter that is split", "\\id JOL\n\\c 2\n\\v 27 You\n\\v 28 It will\n\\c 3\n\\v 1 For",
			[]string{"2:27 is 2:27 You", "2:28 is 3:1 It will", "3:1 is 4:1 For"}},
		{"a chapter that starts later", "\\id ISA\n\\c 9\n\\v 1 But there\n\\v 2 The people",
			[]string{"9:1 is 8:23 But there", "9:2 is 9:1 The people"}},
		{"a book with another code", "\\id DAG\n\\c 4\n\\v 3 How great\n\\v 4 I was",
			[]string{"4:3 is 3:100 How great", "4:4 is 4:1 I was"}},
		{"a verse only this edition has takes a free number", "\\id BAR\n\\c 6\n\\v 1 A copy\n\\v 2 Because",
			[]string{"6:2 is 6:1 Because", "6:1 is 6:73 A copy"}},
		{"the half of a verse that is read at Mass takes its number", "\\id ISA\n\\c 63\n\\v 19 We have\n\\c 64\n\\v 1 Oh that\n\\v 2 as when",
			[]string{"64:1 is 63:19 Oh that", "63:19 is 63:20 We have", "64:2 is 64:1 as when"}},
		{"a psalm's title has no number", "\\id PSA\n\\c 51\n\\d By David, when Nathan came.\n\\q1\n\\v 1 Have mercy",
			[]string{"51:0 is 51:1 By David,", "51:0 is 51:2 when Nathan came.", "51:1 is 51:3 Have mercy"}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := numbered(t, parseBook(t, tc.usfm)); !slices.Equal(got, tc.want) {
				t.Fatalf("got  %q\nwant %q", got, tc.want)
			}
		})
	}
}

func TestCleanUSFMLeavesNoSpaceAfterAMarker(t *testing.T) {
	for in, want := range map[string]string{
		`“\w See|strong="H7200"\w*, \w I|strong="H589"\w* \w am\w*`: "“See, I am",
		`didn’\w t|strong="G3756"\w* \w go\w*`:                      "didn’t go",
		`the \nd LORD\nd*’\w s\w* house \q2 of prayer`:              "the LORD’s house of prayer",
		`increased! \q2 Many`:                                       "increased! Many",
	} {
		if got := cleanUSFM(in); got != want {
			t.Errorf("cleanUSFM(%q) = %q, want %q", in, got, want)
		}
	}
}

func loadBible(t *testing.T, file string) map[string][]model.ChapterPayload {
	t.Helper()
	bible, err := model.LoadJSON("../../data/" + file)
	if err != nil {
		t.Fatal(err)
	}
	books := map[string][]model.ChapterPayload{}
	for _, b := range bible.Books {
		books[b.Code] = b.Chapters
	}
	return books
}

// A verse id opens the same words in every language, however the edition
// numbers them.
func TestEnglishVersesHaveTheSharedIDs(t *testing.T) {
	en, es := loadBible(t, "bible_web_ce.json"), loadBible(t, "bible_cee.json")
	// Verses the English edition does not have, or joins to the one before.
	missing := []string{
		"NUM.25.19", "1SA.21.1", "1KI.11.125", "1KI.22.44", "1CH.12.5", "JDT.16.7", "2MA.12.46", "BAR.3.35", "BAR.6.16", "BAR.6.43", "BAR.6.56",
		"EZK.40.142", "EZK.40.143", "LUK.17.36", "ACT.8.37", "ACT.15.34", "ACT.24.7", "3JN.1.15", "REV.12.18",
	}
	// Translated from another ancient text, with its own division.
	otherText := []string{"TOB", "EST", "SIR"}

	texts := map[string]string{}
	for book, chapters := range en {
		places := map[[2]int]bool{}
		for _, c := range chapters {
			for _, v := range c.Verses {
				id := fmt.Sprintf("%s.%d.%d", book, c.Number, v.Number)
				if _, twice := texts[id]; twice {
					t.Errorf("%s twice", id)
				}
				texts[id] = v.Text
				pc, pv := place(t, c.Number, v)
				if at := [2]int{pc, pv}; pv > 0 && places[at] {
					t.Errorf("%s: %d:%d is printed twice", book, pc, pv)
				} else {
					places[at] = true
				}
			}
		}
	}
	for book, chapters := range es {
		if slices.Contains(otherText, book) {
			continue
		}
		for _, c := range chapters {
			for _, v := range c.Verses {
				id := fmt.Sprintf("%s.%d.%d", book, c.Number, v.Number)
				if texts[id] == "" && !slices.Contains(missing, id) {
					t.Errorf("no English %s", id)
				}
			}
		}
	}

	for id, start := range map[string]string{
		"GEN.32.29":   "He said, “Your name will no longer be called Jacob",
		"EXO.21.37":   "“If a man steals an ox",
		"NUM.17.23":   "On the next day, Moses went into the Tent of the Testimony",
		"1SA.24.7":    "He said to his men, “The LORD forbid",
		"1KI.5.9":     "God gave Solomon abundant wisdom",
		"NEH.10.1":    "Yet for all this, we make a sure covenant",
		"JOB.40.25":   "“Can you draw out Leviathan",
		"SNG.7.1":     "Return, return, Shulammite!",
		"ISA.8.23":    "But there shall be no more gloom",
		"ISA.9.1":     "The people who walked in darkness",
		"ISA.9.5":     "For a child is born to us.",
		"ISA.63.19":   "Oh that you would tear the heavens",
		"JER.8.23":    "Oh that my head were waters",
		"BAR.6.17":    "As the courts are secured on every side",
		"BAR.6.44":    "Whatever is done among them is false.",
		"BAR.6.72":    "Better therefore is the just man",
		"EZK.21.6":    "The LORD’s word came to me",
		"DAN.3.100":   "How great are his signs!",
		"DAN.6.11":    "When Daniel knew",
		"HOS.14.2":    "Israel, return to the LORD your God",
		"JOL.3.1":     "“It will happen afterward, that I will pour out my Spirit",
		"JOL.4.21":    "I will cleanse their blood",
		"JON.2.1":     "The LORD prepared a huge fish",
		"MIC.5.1":     "But you, Bethlehem Ephrathah",
		"ZEC.2.14":    "Sing and rejoice, daughter of Zion!",
		"MAL.3.20":    "But to you who fear my name shall the sun of righteousness arise",
		"MAL.3.23":    "Behold, I will send you Elijah the prophet",
		"ROM.16.25":   "Now to him who is able to establish you",
		"2CO.13.13":   "The grace of the Lord Jesus Christ",
		"JHN.3.16":    "For God so loved the world",
		"PSA.51.3":    "Have mercy on me, God",
		"PSA.100.5":   "For the LORD is good.",
		"PSA.119.105": "Your word is a lamp to my feet",
	} {
		if !strings.HasPrefix(texts[id], start) {
			t.Errorf("%s = %q, want %q", id, texts[id], start)
		}
	}
}

func TestEnglishTextHasNoLooseSpaces(t *testing.T) {
	loose := regexp.MustCompile(`[“‘(] |\pL’ (s|t|ll|re|ve|d|m)\b`)
	for book, chapters := range loadBible(t, "bible_web_ce.json") {
		for _, c := range chapters {
			for _, v := range c.Verses {
				if at := loose.FindString(v.Text); at != "" {
					t.Fatalf("%s %d:%d has %q: %s", book, c.Number, v.Number, at, v.Text)
				}
			}
		}
	}
}
