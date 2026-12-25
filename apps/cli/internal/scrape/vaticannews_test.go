package scrape

import (
	"context"
	"io"
	"strconv"
	"strings"
	"testing"
	"time"
)

type pageFetcher string

func (p pageFetcher) Fetch(context.Context, string) (io.ReadCloser, error) {
	return io.NopCloser(strings.NewReader(string(p))), nil
}

func vaticanNewsPage(readings, gospel []string) pageFetcher {
	section := func(title string, paragraphs []string) string {
		return "<section><h2>" + title + "</h2><p>" + strings.Join(paragraphs, "</p><p>") + "</p></section>"
	}
	return pageFetcher("<html><body>" + section("Lectura del Día", readings) + section("Evangelio del Día", gospel) + "</body></html>")
}

func TestVaticanNewsReadings(t *testing.T) {
	for name, tc := range map[string]struct {
		page pageFetcher
		want []string
	}{
		"labelled sunday": {
			vaticanNewsPage(
				[]string{"Primera lectura", "Lectura del libro del profeta Isaías", "Isaías 9, 1-3. 5-6", "Segunda lectura", "Tito 2, 11-14"},
				[]string{"Lucas 2, 1-14"}),
			[]string{"reading_1 Isaías 9, 1-3. 5-6 (5)", "reading_2 Tito 2, 11-14 (4)", "gospel Lucas 2, 1-14 (14)"},
		},
		"a heading that repeats the citation counts once": {
			vaticanNewsPage(
				[]string{"Primera lectura", "Lectura del segundo libro de Samuel 7,1-5.8b-12.14a.16", "2 Samuel 7, 1-5. 8b-12. 14a. 16", "Segunda lectura", "Romanos 16, 25-27"},
				[]string{"Lectura del santo evangelio según san Lucas 19, 1-10", "Lucas 19, 1-10"}),
			[]string{"reading_1 2 Samuel 7, 1-5. 8b-12. 14a. 16 (12)", "reading_2 Romanos 16, 25-27 (3)", "gospel Lucas 19, 1-10 (10)"},
		},
		"a heading cut short gives way to the citation": {
			vaticanNewsPage(
				[]string{"Lectura de la carta a los Hebreos 1", "Hebreos 11, 32-40"},
				[]string{"Marcos 5, 1-20"}),
			[]string{"reading_1 Hebreos 11, 32-40 (9)", "gospel Marcos 5, 1-20 (20)"},
		},
		"a heading alone is the citation": {
			vaticanNewsPage(
				[]string{"Lectura de la primera carta del apóstol san Juan 3, 7-10"},
				[]string{"Lectura del santo evangelio según san Juan 1, 35-42"}),
			[]string{"reading_1 Lectura de la primera carta del apóstol san Juan 3, 7-10 (4)", "gospel Lectura del santo evangelio según san Juan 1, 35-42 (8)"},
		},
		"the full form of a gospel with a short option": {
			vaticanNewsPage([]string{"Isaías 52, 7-10"}, []string{"Juan 1, 1-18 o 1, 1-5. 9-14"}),
			[]string{"reading_1 Isaías 52, 7-10 (4)", "gospel Juan 1, 1-18 (18)"},
		},
		"a repeated paragraph": {
			vaticanNewsPage([]string{"Primera lectura", "Zacarías 9, 9-10", "Segunda lectura", "Romanos 8, 9. 11-13", "Segunda lectura", "Romanos 8, 9. 11-13"}, []string{"Mateo 11, 25-30"}),
			[]string{"reading_1 Zacarías 9, 9-10 (2)", "reading_2 Romanos 8, 9. 11-13 (4)", "gospel Mateo 11, 25-30 (6)"},
		},
		"a book with its other name": {
			vaticanNewsPage([]string{"Lectura del libro del Eclesiástico", "Eclesiástico (Sirácide) 48, 1-4. 9-11"}, []string{"Mateo 17, 10-13"}),
			[]string{"reading_1 Eclesiástico (Sirácide) 48, 1-4. 9-11 (7)", "gospel Mateo 17, 10-13 (4)"},
		},
		"the heading and the citation in one line": {
			vaticanNewsPage([]string{"Lectura del libro del Sirácide (Eclesiástico) Eclesiástico (Sirácide) 48, 1-4. 9-11"}, []string{"Mateo 17, 10-13"}),
			[]string{"reading_1 Eclesiástico (Sirácide) 48, 1-4. 9-11 (7)", "gospel Mateo 17, 10-13 (4)"},
		},
		"a long heading over two chapters": {
			vaticanNewsPage([]string{"Lectura de la primera carta del apóstol san Juan 3, 22 – 4, 6"}, []string{"Lectura del santo evangelio según san Mateo 4, 12-17. 23-25"}),
			[]string{"reading_1 Lectura de la primera carta del apóstol san Juan 3, 22 – 4, 6 (9)", "gospel Lectura del santo evangelio según san Mateo 4, 12-17. 23-25 (9)"},
		},
		"the book only in the heading": {
			vaticanNewsPage([]string{"Lectura del libro del profeta Isaías", "(61, 9-11)", "La estirpe de los justos será célebre."}, []string{"Lucas 2, 41-51"}),
			[]string{"reading_1 Lectura del libro del profeta Isaías 61, 9-11 (3)", "gospel Lucas 2, 41-51 (11)"},
		},
		"the letters of Esther": {
			vaticanNewsPage([]string{"Lectura del libro de Ester", "Ester 4, 17n. p-r. aa-bb. gg-hh"}, []string{"Mateo 7, 7-12"}),
			[]string{"reading_1 Ester 4, 17n. p-r. aa-bb. gg-hh (8)", "gospel Mateo 7, 7-12 (6)"},
		},
	} {
		t.Run(name, func(t *testing.T) {
			day := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
			doc, err := NewVaticanNewsScraper(tc.page, ChapterLengths{"1JN": {3: 24, 4: 21}}).ScrapeReadings(context.Background(), day, day, nil, nil)
			if err != nil {
				t.Fatal(err)
			}
			var got []string
			for _, r := range doc.Days[0].Readings {
				got = append(got, r.Type+" "+r.Reference+" ("+strconv.Itoa(len(r.VerseIDs))+")")
			}
			if strings.Join(got, "\n") != strings.Join(tc.want, "\n") {
				t.Fatalf("got\n  %s\nwant\n  %s", strings.Join(got, "\n  "), strings.Join(tc.want, "\n  "))
			}
		})
	}
}
