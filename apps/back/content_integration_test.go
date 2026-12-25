package main

import (
	"context"
	"fmt"
	"maps"
	"net/http"
	"strings"
	"testing"

	"saecula/back/internal/saints"
)

// A highlight must never create a row without its verse: the app would list a
// blank entry, and the text could not be recovered.
func TestHighlightAndNoteNeedASavedVerse(t *testing.T) {
	token := authToken(t)
	expect(t, token, http.MethodPut, "/api/bookmarks/JHN.3.16/highlight", map[string]string{"color": "#F5D063"}, http.StatusNotFound)
	expect(t, token, http.MethodPut, "/api/bookmarks/JHN.3.16/note", map[string]string{"note": "n"}, http.StatusNotFound)

	expect(t, token, http.MethodPost, "/api/bookmarks", map[string]string{
		"entity_id": "JHN.3.16", "reference": "Juan 3:16", "verse_text": "Porque tanto amó", "highlight_color": "#F5D063",
	}, http.StatusOK)
	expect(t, token, http.MethodPut, "/api/bookmarks/JHN.3.16/note", map[string]string{"note": "n"}, http.StatusOK)
	expect(t, token, http.MethodPut, "/api/bookmarks/JHN.3.16/highlight", map[string]any{"color": nil}, http.StatusOK)

	got := decode[struct {
		Reference string  `json:"reference"`
		VerseText string  `json:"verse_text"`
		Note      *string `json:"note"`
		Color     *string `json:"highlight_color"`
	}](t, expect(t, token, http.MethodGet, "/api/bookmarks/JHN.3.16", nil, http.StatusOK))
	if got.Reference != "Juan 3:16" || got.VerseText != "Porque tanto amó" || got.Note == nil || got.Color != nil {
		t.Fatalf("after note and clearing the color: %+v", got)
	}
}

func TestMalformedBookmarkIDsAreNotFound(t *testing.T) {
	token := authToken(t)
	expect(t, token, http.MethodDelete, "/api/bookmarks/by-id/abc", nil, http.StatusNotFound)
	expect(t, token, http.MethodDelete, "/api/bookmarks/group/abc", nil, http.StatusNotFound)
}

// The timeline shows events and people. Every verse and paragraph carries a
// year too, and with them a wide range weighs tens of megabytes.
func TestTimelineLeavesOutTheTexts(t *testing.T) {
	token := authToken(t)
	raw := expect(t, token, http.MethodGet, "/api/timeline?start_year=-2000&end_year=2100&lang=es", nil, http.StatusOK)
	got := decode[struct {
		Nodes []struct {
			Labels []string `json:"labels"`
		} `json:"nodes"`
	}](t, raw)
	for _, n := range got.Nodes {
		if n.Labels[0] == "Verse" || n.Labels[0] == "CatechismParagraph" {
			t.Fatalf("a %s is on the timeline (%d nodes, %d bytes)", n.Labels[0], len(got.Nodes), len(raw))
		}
	}
}

// Every Catechism query reads the number out of the id, so one that has none
// would break the whole section.
func TestAdminCannotBreakTheCatechism(t *testing.T) {
	admin := adminToken(t)
	doc := map[string]string{"language_code": "es", "translation_id": "itest", "raw_content": "x"}
	for _, id := range []string{"CCC.intro", "CCC.", "CCC.0", "CCC.99999999999", "CCC.1.2"} {
		expect(t, admin, http.MethodPut, "/api/admin/texts/"+id, doc, http.StatusBadRequest)
	}
	expect(t, admin, http.MethodPut, "/api/admin/texts/CCC.2866", doc, http.StatusNoContent)
	expect(t, admin, http.MethodDelete, "/api/admin/texts/CCC.2866", map[string]string{"language_code": "es", "translation_id": "itest"}, http.StatusNoContent)
	expect(t, admin, http.MethodGet, "/api/catechism?lang=es&from=1&limit=5", nil, http.StatusOK)
}

func TestChapterCountsFollowTheEdition(t *testing.T) {
	ctx := context.Background()
	pool := testPool(t)
	if _, err := pool.Exec(ctx, `INSERT INTO text_documents (entity_id, language_code, translation_id, raw_content)
		VALUES ('MAL.9.1', 'xx', 'itest_edition', 'x') ON CONFLICT DO NOTHING`); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _, _ = pool.Exec(ctx, `DELETE FROM text_documents WHERE translation_id = 'itest_edition'`) })

	token := authToken(t)
	for query, want := range map[string]int{"lang=es": 3, "lang=xx": 9, "lang=es&translation=itest_edition": 9} {
		got := decode[struct {
			Books []struct {
				Code     string `json:"code"`
				Chapters int    `json:"chapters"`
			} `json:"books"`
		}](t, expect(t, token, http.MethodGet, "/api/bible/books?"+query, nil, http.StatusOK))
		chapters := 0
		for _, b := range got.Books {
			if b.Code == "MAL" {
				chapters = b.Chapters
			}
		}
		if chapters != want {
			t.Errorf("%s: Malachi has %d chapters, want %d", query, chapters, want)
		}
	}
}

// An edition can print a verse in another chapter than the one in its id.
func TestChaptersAreTheOnesTheEditionPrints(t *testing.T) {
	ctx := context.Background()
	pool := testPool(t)
	t.Cleanup(func() { _, _ = pool.Exec(ctx, `DELETE FROM text_documents WHERE translation_id = 'itest_edition'`) })
	if _, err := pool.Exec(ctx, `INSERT INTO text_documents (entity_id, language_code, translation_id, raw_content, metadata) VALUES
		('JOL.2.27', 'xx', 'itest_edition', 'a', '{}'),
		('JOL.3.1', 'xx', 'itest_edition', 'b', '{"chapter": 2, "verse": 28}'),
		('JOL.4.1', 'xx', 'itest_edition', 'c', '{"chapter": 3, "verse": 1}'),
		('PSA.51.1', 'xx', 'itest_edition', 'title', '{"chapter": 51, "verse": 0}'),
		('PSA.51.2', 'xx', 'itest_edition', 'title too', '{"chapter": 51, "verse": 0}'),
		('PSA.51.3', 'xx', 'itest_edition', 'mercy', '{"chapter": 51, "verse": 1}')
		ON CONFLICT DO NOTHING`); err != nil {
		t.Fatal(err)
	}
	token := authToken(t)
	for path, want := range map[string]string{
		"JOL/2":  "27=JOL.2.27 28=JOL.3.1",
		"JOL/3":  "1=JOL.4.1",
		"PSA/51": "0=PSA.51.1 0=PSA.51.2 1=PSA.51.3",
	} {
		chapter := decode[struct {
			Verses []struct {
				EntityID string `json:"entity_id"`
				Number   int    `json:"number"`
			} `json:"verses"`
		}](t, expect(t, token, http.MethodGet, "/api/bible/"+path+"?lang=xx", nil, http.StatusOK))
		var got []string
		for _, v := range chapter.Verses {
			got = append(got, fmt.Sprintf("%d=%s", v.Number, v.EntityID))
		}
		if strings.Join(got, " ") != want {
			t.Errorf("%s: got %q, want %q", path, strings.Join(got, " "), want)
		}
	}
	expect(t, token, http.MethodGet, "/api/bible/JOL/4?lang=xx", nil, http.StatusNotFound)
}

// The verses a paragraph cites are named with the numbers of the reader's Bible.
func TestVersePlacesAreTheOnesOfTheLanguage(t *testing.T) {
	ctx := context.Background()
	pool := testPool(t)
	t.Cleanup(func() { _, _ = pool.Exec(ctx, `DELETE FROM text_documents WHERE translation_id = 'itest_places'`) })
	if _, err := pool.Exec(ctx, `INSERT INTO text_documents (entity_id, language_code, translation_id, raw_content, metadata) VALUES
		('PSA.51.3', 'xy', 'itest_places', 'mercy', '{"chapter": 51, "verse": 1}'),
		('JHN.3.16', 'xy', 'itest_places', 'loved', '{}') ON CONFLICT DO NOTHING`); err != nil {
		t.Fatal(err)
	}
	got, err := saints.NewPostgresRepository(pool, nil, "", nil).VersePlaces(ctx, []string{"PSA.51.3", "JHN.3.16", "MAT.1.1"}, "xy")
	want := map[string][2]int{"PSA.51.3": {51, 1}, "JHN.3.16": {3, 16}}
	if err != nil || !maps.Equal(got, want) {
		t.Errorf("places = %v, %v, want %v", got, err, want)
	}
}

// Esther prints its Greek parts with letters, and a chapter can print its verses in
// another order than the one of their numbers.
func TestChaptersKeepTheLettersTitlesAndOrderOfTheEdition(t *testing.T) {
	ctx := context.Background()
	pool := testPool(t)
	t.Cleanup(func() { _, _ = pool.Exec(ctx, `DELETE FROM text_documents WHERE translation_id = 'itest_letters'`) })
	if _, err := pool.Exec(ctx, `INSERT INTO text_documents (entity_id, language_code, translation_id, raw_content, metadata) VALUES
		('EST.4.17', 'xz', 'itest_letters', 'a', '{}'),
		('EST.4.101', 'xz', 'itest_letters', 'b', '{"chapter": 4, "verse": 17, "label": "17a"}'),
		('EST.4.102', 'xz', 'itest_letters', 'c', '{"chapter": 4, "verse": 17, "label": "17b"}'),
		('ISA.38.6', 'xz', 'itest_letters', 'd', '{"chapter": 38, "verse": 6, "position": 1}'),
		('ISA.38.21', 'xz', 'itest_letters', 'e', '{"chapter": 38, "verse": 21, "position": 2}'),
		('ISA.38.7', 'xz', 'itest_letters', 'f', '{"chapter": 38, "verse": 7, "position": 3, "title": "The sign"}')
		ON CONFLICT DO NOTHING`); err != nil {
		t.Fatal(err)
	}
	token := authToken(t)
	for path, want := range map[string]string{
		"EST/4":  "17=EST.4.17 17a=EST.4.101 17b=EST.4.102",
		"ISA/38": "6=ISA.38.6 21=ISA.38.21 The sign: 7=ISA.38.7",
	} {
		chapter := decode[struct {
			Verses []struct {
				EntityID string `json:"entity_id"`
				Number   int    `json:"number"`
				Label    string `json:"label"`
				Title    string `json:"title"`
			} `json:"verses"`
		}](t, expect(t, token, http.MethodGet, "/api/bible/"+path+"?lang=xz", nil, http.StatusOK))
		var got []string
		for _, v := range chapter.Verses {
			label := v.Label
			if label == "" {
				label = fmt.Sprint(v.Number)
			}
			if v.Title != "" {
				label = v.Title + ": " + label
			}
			got = append(got, label+"="+v.EntityID)
		}
		if strings.Join(got, " ") != want {
			t.Errorf("%s: got %q, want %q", path, strings.Join(got, " "), want)
		}
	}
}
