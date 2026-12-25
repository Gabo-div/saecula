package scrape

import (
	"slices"
	"testing"

	"saecula/cli/internal/model"
)

func bibleLengths(t *testing.T) ChapterLengths {
	t.Helper()
	bible, err := model.LoadJSON("../../data/bible_cee.json")
	if err != nil {
		t.Fatal(err)
	}
	return ChapterLengthsFromBible(bible)
}

func reading(t *testing.T, kind, ref string, lengths ChapterLengths) model.Reading {
	t.Helper()
	ids, err := ExpandReference(ref, "", lengths)
	if err != nil {
		t.Fatal(err)
	}
	return model.Reading{Type: kind, Reference: ref, VerseIDs: ids}
}

func TestAddPsalms(t *testing.T) {
	lengths := bibleLengths(t)
	first := func(ref string) model.Reading { return reading(t, "reading_1", ref, lengths) }
	gospel := func(ref string) model.Reading { return reading(t, "gospel", ref, lengths) }

	cases := []struct {
		name     string
		date     string
		readings []model.Reading
		want     string // the psalm's reference, "" for none
	}{
		{"weekday, Year I", "2027-01-11", []model.Reading{first("Hebrews 1:1-6"), gospel("Mark 1:14-20")}, "Psalm 97:1, 2b, 6, 7c, 9"},
		{"same gospel, Year II", "2027-01-11", []model.Reading{first("1 Samuel 1:1-8"), gospel("Mark 1:14-20")}, "Psalm 116:12-13, 14-17, 18-19"},
		{"Sunday, Cycle B", "2026-11-29", []model.Reading{first("Isaiah 63:16-17, 19; 64:2-7"), reading(t, "reading_2", "1 Corinthians 1:3-9", lengths), gospel("Mark 13:33-37")}, "Psalm 80:2-3, 15-16, 18-19"},
		{"readings cut a little differently", "2026-12-26", []model.Reading{first("Acts 6:8-10; 7:54-60"), gospel("Matthew 10:17-22")}, "Psalm 31:3cd-4, 6, 8ab, 16bc, 17"},
		{"a canticle instead of a psalm", "2026-12-22", []model.Reading{first("1 Samuel 1:24-28"), gospel("Luke 1:46-56")}, "1 Samuel 2:1, 4-5, 6-7, 8abcd"},
		{"only the gospel, of one Mass", "2027-02-18", []model.Reading{gospel("Matthew 7:7-12")}, "Psalm 138:1-2ab, 2cde-3, 7c-8"},
		{"only the gospel, of several Masses", "2027-01-11", []model.Reading{gospel("Mark 1:14-20")}, ""},
		{"readings of Advent", "2027-12-20", []model.Reading{first("Isaiah 7:10-14"), gospel("Luke 1:26-38")}, "Psalm 24:1-2, 3-4ab, 5-6"},
		{"the same readings at the Annunciation", "2026-03-25", []model.Reading{first("Isaiah 7:10-14"), gospel("Luke 1:26-38")}, "Psalm 40:7-8a, 8b-9, 10, 11"},
		{"Holy Saturday has no Mass", "2027-03-27", []model.Reading{first("Hebrews 4:1-16"), gospel("Matthew 27:62-66")}, ""},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			days := []model.DayReadings{{Date: tc.date, Readings: slices.Clone(tc.readings)}}
			without := AddPsalms(days, lengths)

			got := days[0].Readings
			if tc.want == "" {
				if len(got) != len(tc.readings) || !slices.Equal(without, []string{tc.date}) {
					t.Fatalf("got %+v, reported %v; want no psalm, and the day reported", got, without)
				}
				return
			}
			if len(without) != 0 {
				t.Fatalf("reported %v as days without a psalm", without)
			}
			at := 0
			if tc.readings[0].Type == "reading_1" {
				at = 1
			}
			psalm := got[at]
			if len(got) != len(tc.readings)+1 || psalm.Type != "responsorial_psalm" || psalm.Reference != tc.want {
				t.Fatalf("got %+v; want %q right after the first reading", got, tc.want)
			}
			if len(psalm.VerseIDs) == 0 {
				t.Fatal("the psalm has no verses")
			}
		})
	}
}

func TestAddPsalmsKeepsThePsalmOfTheDay(t *testing.T) {
	lengths := bibleLengths(t)
	days := []model.DayReadings{{Date: "2026-01-12", Readings: []model.Reading{
		reading(t, "reading_1", "Hebrews 1:1-6", lengths),
		reading(t, "responsorial_psalm", "Psalm 1:1-2", lengths),
		reading(t, "gospel", "Mark 1:14-20", lengths),
	}}}
	without := AddPsalms(days, lengths)
	if got := days[0].Readings; len(without) != 0 || len(got) != 3 || got[1].Reference != "Psalm 1:1-2" {
		t.Fatalf("got %+v, reported %v", got, without)
	}
}

func TestLectionaryCitationsExist(t *testing.T) {
	lengths := bibleLengths(t)
	masses := lectionaryMasses()
	if len(masses) < 900 {
		t.Fatalf("%d Masses, the table is not whole", len(masses))
	}
	for _, m := range masses {
		for _, ref := range slices.Concat(m.FirstReading, m.Gospel, []string{m.Psalm}) {
			if _, err := ExpandReference(ref, "", lengths); err != nil {
				t.Errorf("no. %s: %v", m.Lectionary, err)
			}
		}
	}
}
