package scrape

import (
	"slices"
	"strings"

	"saecula/cli/internal/model"
)

// A verse has one id in every language, numbered like the CEE Spanish and the
// lectionary, so that a reading, a saved verse or the verse of the day opens the
// same words in any edition. The English Bible divides some chapters elsewhere
// and leaves the titles of the psalms out of the count: its verses get the shared
// id, and keep the number they are printed with in their metadata.

// webMoves lists the English verses printed at another place than their id: from
// chapter:first to chapter:last, the ids start at toChapter:to.
//
// A verse that only English has takes a number no edition uses: the title of the
// letter of Jeremiah (BAR 6:1), and the second of two verses that are one in the
// others (NEH 7:69, BAR 6:13, 2CO 13:13). Of ISA 63:19 and 64:1 it is the first, because the
// lectionary cites the other half.
var webMoves = []struct {
	book                                string
	chapter, first, last, toChapter, to int
}{
	{"GEN", 31, 55, 55, 32, 1}, {"GEN", 32, 1, 32, 32, 2},
	{"EXO", 8, 1, 4, 7, 26}, {"EXO", 8, 5, 32, 8, 1}, {"EXO", 22, 1, 1, 21, 37}, {"EXO", 22, 2, 31, 22, 1},
	{"LEV", 6, 1, 7, 5, 20}, {"LEV", 6, 8, 30, 6, 1},
	{"NUM", 16, 36, 50, 17, 1}, {"NUM", 17, 1, 13, 17, 16}, {"NUM", 29, 40, 40, 30, 1}, {"NUM", 30, 1, 16, 30, 2},
	{"DEU", 12, 32, 32, 13, 1}, {"DEU", 13, 1, 18, 13, 2}, {"DEU", 22, 30, 30, 23, 1}, {"DEU", 23, 1, 25, 23, 2},
	{"DEU", 29, 1, 1, 28, 69}, {"DEU", 29, 2, 29, 29, 1},
	{"1SA", 21, 1, 15, 21, 2}, {"1SA", 23, 29, 29, 24, 1}, {"1SA", 24, 1, 22, 24, 2},
	{"2SA", 18, 33, 33, 19, 1}, {"2SA", 19, 1, 43, 19, 2},
	{"1KI", 4, 21, 34, 5, 1}, {"1KI", 5, 1, 18, 5, 15}, {"1KI", 22, 44, 53, 22, 45},
	{"2KI", 11, 21, 21, 12, 1}, {"2KI", 12, 1, 21, 12, 2},
	{"1CH", 6, 1, 15, 5, 27}, {"1CH", 6, 16, 81, 6, 1}, {"1CH", 12, 5, 40, 12, 6},
	{"2CH", 2, 1, 1, 1, 18}, {"2CH", 2, 2, 18, 2, 1}, {"2CH", 14, 1, 1, 13, 23}, {"2CH", 14, 2, 15, 14, 1},
	{"NEH", 4, 1, 6, 3, 33}, {"NEH", 4, 7, 23, 4, 1}, {"NEH", 7, 69, 69, 7, 73}, {"NEH", 7, 70, 73, 7, 69},
	{"NEH", 9, 38, 38, 10, 1}, {"NEH", 10, 1, 39, 10, 2},
	{"EST", 4, 18, 47, 4, 101}, {"EST", 10, 4, 14, 10, 101}, // the Greek parts, see estherIDs
	{"JDT", 16, 1, 1, 15, 14}, {"JDT", 16, 2, 7, 16, 1},
	{"JOB", 41, 1, 8, 40, 25}, {"JOB", 41, 9, 34, 41, 1},
	{"ECC", 5, 1, 1, 4, 17}, {"ECC", 5, 2, 20, 5, 1},
	{"SNG", 6, 13, 13, 7, 1}, {"SNG", 7, 1, 13, 7, 2},
	{"ISA", 9, 1, 1, 8, 23}, {"ISA", 9, 2, 21, 9, 1},
	{"ISA", 63, 19, 19, 63, 20}, {"ISA", 64, 1, 1, 63, 19}, {"ISA", 64, 2, 12, 64, 1},
	{"JER", 9, 1, 1, 8, 23}, {"JER", 9, 2, 26, 9, 1},
	{"BAR", 3, 35, 37, 3, 36}, {"BAR", 6, 1, 1, 6, 73}, {"BAR", 6, 2, 12, 6, 1}, {"BAR", 6, 13, 13, 6, 74},
	{"BAR", 6, 14, 16, 6, 12}, {"BAR", 6, 17, 17, 6, 15}, {"BAR", 6, 18, 42, 6, 17}, {"BAR", 6, 43, 43, 6, 42},
	{"BAR", 6, 51, 51, 6, 75}, {"BAR", 6, 52, 55, 6, 51}, {"BAR", 6, 56, 56, 6, 55}, {"BAR", 6, 58, 58, 6, 76},
	{"BAR", 6, 59, 73, 6, 58},
	{"EZK", 20, 45, 49, 21, 1}, {"EZK", 21, 1, 32, 21, 6},
	{"DAN", 4, 1, 3, 3, 98}, {"DAN", 4, 4, 37, 4, 1}, {"DAN", 5, 31, 31, 6, 1}, {"DAN", 6, 1, 28, 6, 2},
	{"HOS", 1, 10, 11, 2, 1}, {"HOS", 2, 1, 23, 2, 3}, {"HOS", 11, 12, 12, 12, 1}, {"HOS", 12, 1, 14, 12, 2},
	{"HOS", 13, 16, 16, 14, 1}, {"HOS", 14, 1, 9, 14, 2},
	{"JOL", 2, 28, 32, 3, 1}, {"JOL", 3, 1, 21, 4, 1},
	{"JON", 1, 17, 17, 2, 1}, {"JON", 2, 1, 10, 2, 2},
	{"MIC", 5, 1, 1, 4, 14}, {"MIC", 5, 2, 15, 5, 1},
	{"NAM", 1, 15, 15, 2, 1}, {"NAM", 2, 1, 13, 2, 2},
	{"ZEC", 1, 18, 21, 2, 1}, {"ZEC", 2, 1, 13, 2, 5},
	{"MAL", 4, 1, 6, 3, 19},
	{"ROM", 14, 24, 26, 16, 25},
	{"2CO", 13, 13, 13, 13, 14}, {"2CO", 13, 14, 14, 13, 13},
}

// sharedPlace is the chapter and the verse of the id of an English verse.
func sharedPlace(book string, chapter, verse int) (int, int) {
	if book == "PSA" {
		return chapter, hebrewVerse(chapter, verse)
	}
	for _, m := range webMoves {
		if m.book == book && m.chapter == chapter && m.first <= verse && verse <= m.last {
			return m.toChapter, m.to + verse - m.first
		}
	}
	return chapter, verse
}

// titleVerses is how many verses of a psalm are its title in the shared
// numbering.
func titleVerses(psalm int) int {
	switch psalm {
	case 3, 4, 5, 6, 7, 8, 9, 12, 13, 18, 19, 20, 21, 22, 30, 31, 34, 36, 38, 39, 40,
		41, 42, 44, 45, 46, 47, 48, 49, 53, 55, 56, 57, 58, 59, 61, 62, 63, 64, 65, 67,
		68, 69, 70, 75, 76, 77, 80, 81, 83, 84, 85, 88, 89, 92, 102, 108, 140, 142:
		return 1
	case 51, 52, 54, 60:
		return 2
	}
	return 0
}

// titleAsVerses gives a psalm's title the verses it takes. The titles of two
// verses name the author in the first and the occasion in the second.
func titleAsVerses(psalm int, title string) []model.Verse {
	switch titleVerses(psalm) {
	case 1:
		return []model.Verse{{Number: 1, Text: title}}
	case 2:
		author, occasion, _ := strings.Cut(title, ", when ")
		return []model.Verse{{Number: 1, Text: author + ","}, {Number: 2, Text: "when " + occasion}}
	}
	return nil
}

// hebrewVerse is the shared number of a psalm's verse in an English Bible.
func hebrewVerse(psalm, verse int) int {
	if psalm == 13 && verse == 6 {
		return 6 // the end of the verse that English splits into 5 and 6
	}
	return verse + titleVerses(psalm)
}

// usfmVerse is a verse where the edition prints it. The title of a psalm is its
// verse 0.
type usfmVerse struct {
	chapter, number int
	text            string
	title           string // the heading over it
}

// shareNumbers files the verses of a book under the chapter and the number of
// their ids.
func shareNumbers(book string, verses []usfmVerse) []model.ChapterPayload {
	var chapters []model.ChapterPayload
	add := func(chapter, number int, v usfmVerse) {
		i := slices.IndexFunc(chapters, func(c model.ChapterPayload) bool { return c.Number == chapter })
		if i < 0 {
			i = len(chapters)
			chapters = append(chapters, model.ChapterPayload{Number: chapter})
		}
		c := &chapters[i]
		if same := slices.IndexFunc(c.Verses, func(o model.Verse) bool { return o.Number == number }); same >= 0 {
			c.Verses[same].Text += " " + v.text
			return
		}
		verse := model.Verse{Number: number, Text: v.text}
		if chapter != v.chapter || number != v.number || v.title != "" {
			verse.Metadata = printedPlace{Chapter: v.chapter, Verse: v.number, Title: v.title}.json()
		}
		c.Verses = append(c.Verses, verse)
	}

	for _, v := range verses {
		if v.number == 0 {
			for i, t := range titleAsVerses(v.chapter, v.text) {
				title := v.title
				if i > 0 {
					title = ""
				}
				add(v.chapter, t.Number, usfmVerse{v.chapter, 0, t.Text, title})
			}
			continue
		}
		chapter, number := sharedPlace(book, v.chapter, v.number)
		add(chapter, number, v)
	}
	slices.SortFunc(chapters, func(a, b model.ChapterPayload) int { return a.Number - b.Number })
	for _, c := range chapters {
		slices.SortFunc(c.Verses, func(a, b model.Verse) int { return a.Number - b.Number })
	}
	return chapters
}
