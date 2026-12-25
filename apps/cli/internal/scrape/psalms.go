package scrape

import (
	_ "embed"
	"encoding/json"
	"slices"
	"sync"
	"time"

	"saecula/cli/internal/model"
)

// lectionaryPsalmsJSON pairs the first reading and the gospel of each Mass with
// its responsorial psalm: Sundays first, then weekdays, then saints. The Easter
// Vigil is left out, it has a psalm after every reading. See SOURCES.md.
//
//go:embed lectionary_psalms.json
var lectionaryPsalmsJSON []byte

type lectionaryMass struct {
	Lectionary   string   `json:"lectionary"`
	FirstReading []string `json:"reading_1"` // more than one when the day offers a choice
	Gospel       []string `json:"gospel"`
	Psalm        string   `json:"psalm"`
	// When the Mass can fall, for the seasons whose readings come back on a
	// feast of another time of the year with a different psalm.
	Months []time.Month `json:"months"`
}

var lectionaryMasses = sync.OnceValue(func() []lectionaryMass {
	var masses []lectionaryMass
	if err := json.Unmarshal(lectionaryPsalmsJSON, &masses); err != nil {
		panic(err) // embedded: a malformed table is a build error
	}
	return masses
})

const psalmType = "responsorial_psalm"

// AddPsalms gives every day that lacks the responsorial psalm the one the
// lectionary pairs with its readings, right after the first reading, and returns
// the dates left without one.
func AddPsalms(days []model.DayReadings, lengths ChapterLengths) []string {
	type mass struct{ first, gospel, psalm verseOptions }
	masses := make([]mass, len(lectionaryMasses()))
	for i, m := range lectionaryMasses() {
		masses[i] = mass{expandOptions(m.FirstReading, lengths), expandOptions(m.Gospel, lengths), expandOptions([]string{m.Psalm}, lengths)}
	}

	var without []string
	for d := range days {
		day := &days[d]
		if slices.ContainsFunc(day.Readings, func(r model.Reading) bool { return r.Type == psalmType }) {
			continue
		}
		first, gospel, month := versesOf(day, "reading_1"), versesOf(day, "gospel"), monthOf(day)

		// Editions cut the same passage a verse or two apart, so the closest Mass
		// wins. Without its first reading a day is only known by a gospel read in
		// one Mass: most are read in several, each with its own psalm.
		best, score, tied := -1, 0.0, false
		for i, m := range masses {
			if months := lectionaryMasses()[i].Months; len(months) > 0 && !slices.Contains(months, month) {
				continue
			}
			byFirst, byGospel := m.first.likeness(first), m.gospel.likeness(gospel)
			if len(first) > 0 && byFirst == 0 {
				continue
			}
			switch s := byFirst + byGospel; {
			case s > score:
				best, score, tied = i, s, false
			case s == score && best >= 0 && !slices.Equal(m.psalm[0], masses[best].psalm[0]):
				tied = true
			}
		}
		if (len(first) > 0 && score < 1) || (len(first) == 0 && (score < 0.8 || tied)) {
			without = append(without, day.Date)
			continue
		}

		at := slices.IndexFunc(day.Readings, func(r model.Reading) bool { return r.Type == "reading_1" }) + 1
		day.Readings = slices.Insert(day.Readings, at, model.Reading{
			Type:      psalmType,
			Reference: lectionaryMasses()[best].Psalm,
			VerseIDs:  masses[best].psalm[0],
		})
	}
	return without
}

func monthOf(day *model.DayReadings) time.Month {
	date, _ := time.Parse(time.DateOnly, day.Date)
	return date.Month()
}

func versesOf(day *model.DayReadings, kind string) []string {
	for _, r := range day.Readings {
		if r.Type == kind {
			return r.VerseIDs
		}
	}
	return nil
}

// verseOptions holds the verses of each passage a Mass offers for one reading.
type verseOptions [][]string

func expandOptions(refs []string, lengths ChapterLengths) verseOptions {
	options := make(verseOptions, len(refs))
	for i, ref := range refs {
		// A passage over several chapters needs lengths; without them it matches nothing.
		options[i], _ = ExpandReference(ref, "", lengths)
	}
	return options
}

// likeness is the share of verses in common with the closest option, 0 to 1.
func (o verseOptions) likeness(verses []string) float64 {
	best := 0.0
	for _, option := range o {
		common := 0
		for _, v := range verses {
			if slices.Contains(option, v) {
				common++
			}
		}
		if all := len(option) + len(verses) - common; all > 0 {
			best = max(best, float64(common)/float64(all))
		}
	}
	return best
}
