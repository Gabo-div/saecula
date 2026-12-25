package scrape

import (
	"encoding/json"
	"fmt"
	"regexp"
	"strconv"
	"strings"

	"saecula/cli/internal/model"
)

// verseMark is a verse as an edition prints it: "17a" is the number 17 and the
// suffix "a", "30-31" the number 30 and the suffix "-31".
type verseMark struct {
	number int
	suffix string
	title  string // the heading over it
	text   string
}

func (m verseMark) lettered() bool {
	return m.suffix != "" && m.suffix[0] != '-'
}

// printedPlace is the metadata of a verse that is not printed as its id says.
type printedPlace struct {
	Chapter int    `json:"chapter"`
	Verse   int    `json:"verse"`
	Label   string `json:"label,omitempty"` // what is printed, when it is more than the number
	Title   string `json:"title,omitempty"`
	// Position is the order in the chapter, set on all the verses of the ones that
	// are not printed in the order of their numbers.
	Position int `json:"position,omitempty"`
}

func (p printedPlace) json() json.RawMessage {
	raw, _ := json.Marshal(p) // numbers and strings: it cannot fail
	return raw
}

// letteredVerse is where the ids of the verses that share a number with another
// start. No chapter without letters is that long, but Psalm 119.
const letteredVerse = 100

var versePattern = regexp.MustCompile(`^\s*(\d+)(-\d+|[a-z]{1,2}\b)?`)

// parseVerseMark reads "17a", "30-31" or "1 (9)", which is 1 in the numbering that
// the editions share.
func parseVerseMark(s string) (number int, suffix string, ok bool) {
	m := versePattern.FindStringSubmatch(s)
	if m == nil {
		return 0, "", false
	}
	number, err := strconv.Atoi(m[1])
	return number, m[2], err == nil
}

// estherIDs names the verses of the Greek parts of Esther, which every edition
// prints with letters of its own. Verse n of a part has the id 100 + n, so the same
// words have one id in all of them, and the words that one edition has alone an id
// from 150 on. The key is the chapter and the verse the letters follow; "+" is a
// verse printed with a number that was already used.
type estherIDs map[string]string

var (
	estherCEE = estherIDs{
		"3:13": "a101 b102 c103 d104 e105 f106 g107",
		"4:17": "a101 b102 c103 d105 e107 f108 g109 h110 i111 k112 l114 m116 n117 o119 p121 q122 r123 s124 t125 u126 v127 x128 y129 z130",
		"5:1":  "a101 b105 c106 d107 e108 f109",
		"5:2":  "+112 a113 b115",
		"8:12": "a150 b101 c102 d104 e105 f106 g107 h108 i109 k110 l111 m112 n113 o114 p115 q116 r117 s119 t121 u122 v124",
		"9:19": "a119",
		"10:3": "a101 b102 c103 d104 e105 f106 g107 h108 i109 k110 l111",
	}
	estherNovaVulgata = estherIDs{
		"1:1":  "a101 b102 c103 d104 e105 f106 g107 h108 i109 k110",
		"3:13": "a101 b102 c103 d104 e105 f106 g107 h108",
		"4:8":  "a165",
		"3:15": "a151 b152 c153 d154 e155 f156 g157 h158 i159",
		"4:17": "a151 b152 c102 d103 e104 f106 g107 h153 i108 k109 l110 m111 n112 o113 p154 q114 r115 s155 t156 u157 v158 x159 y160 z161 " +
			"aa116 bb162 cc126 dd128 ee129 ff127 gg124 hh125 ii163 kk164",
		"5:2":  "a102 b103 c104 d105 e106 f107 g108 h109 i110 k111 l112 m113 n114 o115 p116",
		"8:12": "a151 b152 c150 d101 e102 f103 g104 h105 i106 k107 l108 m109 n110 o111 p112 q113 r114 s115 t116 u117 v118 x119 y120 z121 aa122 bb123 cc124",
		"9:19": "a120",
		"10:3": "a101 b102 c103 d104 e105 f106 g107 h108 i109 k110",
	}
)

// verse is the number of the id of a lettered verse, or 0.
func (ids estherIDs) verse(chapter, number int, suffix string) int {
	for _, entry := range strings.Fields(ids[fmt.Sprintf("%d:%d", chapter, number)]) {
		at := strings.IndexAny(entry, "0123456789")
		if entry[:at] == suffix {
			n, _ := strconv.Atoi(entry[at:])
			return n
		}
	}
	return 0
}

// joinHalves makes one verse of the halves that are printed together, "6a" and
// "6b".
func joinHalves(marks []verseMark) []verseMark {
	var out []verseMark
	for i, m := range marks {
		if i > 0 && m.lettered() && marks[i-1].lettered() && marks[i-1].number == m.number {
			out[len(out)-1].text += " " + m.text
			out[len(out)-1].suffix = ""
			continue
		}
		out = append(out, m)
	}
	return out
}

// fileVerses gives the verses of a chapter their ids and says in their metadata how
// they are printed. A number that repeats without a letter is a variant of the text:
// it is dropped and counted.
func fileVerses(chapter int, marks []verseMark, esther estherIDs) (verses []model.Verse, dropped int) {
	if esther == nil {
		marks = joinHalves(marks)
	}
	var places []printedPlace
	used := map[int]bool{}
	for _, m := range marks {
		id, label := m.number, ""
		if m.suffix != "" {
			label = strconv.Itoa(m.number) + m.suffix
		}
		if m.lettered() {
			if n := esther.verse(chapter, m.number, m.suffix); n > 0 {
				id = n
			} else if m.suffix != "a" || used[id] {
				id = letteredVerse + m.number
			}
		} else if used[id] {
			id = esther.verse(chapter, m.number, "+")
		}
		if id == 0 || used[id] {
			dropped++
			continue
		}
		used[id] = true
		verses = append(verses, model.Verse{Number: id, Text: m.text})
		places = append(places, printedPlace{Chapter: chapter, Verse: m.number, Label: label, Title: m.title})
	}

	inOrder := true
	for i := 1; i < len(verses); i++ {
		if places[i].Verse < places[i-1].Verse || places[i].Verse == places[i-1].Verse && verses[i].Number < verses[i-1].Number {
			inOrder = false
		}
	}
	for i, p := range places {
		if !inOrder {
			p.Position = i + 1
		}
		if p != (printedPlace{Chapter: chapter, Verse: verses[i].Number}) {
			verses[i].Metadata = p.json()
		}
	}
	return verses, dropped
}
