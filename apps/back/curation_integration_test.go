package main

import (
	"bytes"
	"context"
	"fmt"
	"image"
	"image/jpeg"
	"io"
	"maps"
	"mime/multipart"
	"net/http"
	"slices"
	"strings"
	"testing"
	"time"
)

// fakeBucket stands for R2: it answers with the keys a picture would get.
type fakeBucket struct{ keys []string }

var testBucket = &fakeBucket{}

func (b *fakeBucket) Publish(_ context.Context, category, id string, _ []byte) (map[string]string, error) {
	variants := map[string]string{}
	for _, width := range []string{"1200", "600"} {
		variants[width] = fmt.Sprintf("%s/%s-%s.jpg", category, id, width)
		b.keys = append(b.keys, variants[width])
	}
	return variants, nil
}

func (b *fakeBucket) Remove(_ context.Context, keys ...string) error {
	b.keys = slices.DeleteFunc(b.keys, func(k string) bool { return slices.Contains(keys, k) })
	return nil
}

type curatedDay struct {
	Date         string   `json:"date"`
	Curated      bool     `json:"curated"`
	VerseIDs     []string `json:"verse_ids"`
	Reference    string   `json:"reference"`
	Text         string   `json:"text"`
	ImageID      string   `json:"image_id"`
	ImageURL     string   `json:"image_url"`
	Celebrations []struct {
		Name string `json:"name"`
		Rank string `json:"rank"`
	} `json:"celebrations"`
	Paragraphs []struct {
		Number int    `json:"number"`
		Text   string `json:"text"`
	} `json:"paragraphs"`
	Own *struct {
		Names map[string]string `json:"names"`
		Rank  string            `json:"rank"`
		Color string            `json:"color"`
	} `json:"own_celebration"`
}

func curatedDays(t *testing.T, token, from, to string) []curatedDay {
	t.Helper()
	return decode[struct {
		Days []curatedDay `json:"days"`
	}](t, expect(t, token, http.MethodGet, "/api/curation/days?from="+from+"&to="+to, nil, http.StatusOK)).Days
}

func TestCurationIsForAdmins(t *testing.T) {
	reader := authToken(t)
	for _, path := range []string{"/coverage?from=2026-12-25", "/days?from=2026-12-25&to=2026-12-26", "/pictures", "/saints"} {
		expect(t, "", http.MethodGet, "/api/curation"+path, nil, http.StatusUnauthorized)
		expect(t, reader, http.MethodGet, "/api/curation"+path, nil, http.StatusForbidden)
	}
	expect(t, reader, http.MethodPut, "/api/curation/days/2030-10-10", map[string]any{}, http.StatusForbidden)
}

func TestCuratingADay(t *testing.T) {
	token := adminToken(t)
	const date = "2030-10-10"
	path := "/api/curation/days/" + date
	empty := map[string]any{"verse_ids": []string{}, "catechism_numbers": []int{}, "image_id": "", "own_celebration": nil}
	t.Cleanup(func() {
		ctx, pool := context.Background(), testPool(t)
		_, _ = pool.Exec(ctx, `DELETE FROM daily_features WHERE feature_date = $1`, date)
		_, _ = pool.Exec(ctx, `DELETE FROM own_celebrations WHERE feature_date = $1`, date)
	})

	// Nobody has touched it: the app shows its rotation.
	before := curatedDays(t, token, date, "2030-10-12")
	if len(before) != 3 || before[0].Date != date || before[0].Curated || before[0].Text == "" ||
		len(before[0].VerseIDs) != 1 || len(before[0].Paragraphs) != 1 || len(before[0].Celebrations) == 0 || before[0].Own != nil {
		t.Fatalf("an untouched day = %+v", before)
	}

	names := map[string]string{"es": "Fiesta de prueba", "en": "Test feast", "la": "Festum probationis"}
	expect(t, token, http.MethodPut, path, map[string]any{
		"verse_ids": []string{"LUK.1.46", "LUK.1.47"}, "catechism_numbers": []int{2617, 721}, "image_id": "rubens-assumption",
		"own_celebration": map[string]any{"names": names, "rank": "FEAST", "color": "RED"},
	}, http.StatusNoContent)

	got := curatedDays(t, token, date, date)[0]
	if !got.Curated || got.Reference != "Lucas 1:46-47" || !strings.Contains(got.Text, "alma") ||
		got.ImageID != "rubens-assumption" || !strings.HasSuffix(got.ImageURL, "-600.jpg") {
		t.Fatalf("the saved day = %+v", got)
	}
	if len(got.Paragraphs) != 2 || got.Paragraphs[0].Number != 2617 || got.Paragraphs[0].Text == "" {
		t.Fatalf("paragraphs keep the order they were given: %+v", got.Paragraphs)
	}
	if got.Celebrations[0].Name != "Fiesta de prueba" || got.Own == nil || !maps.Equal(got.Own.Names, names) || got.Own.Color != "RED" {
		t.Fatalf("celebrations = %+v, own = %+v", got.Celebrations, got.Own)
	}

	// What the readers get.
	daily := decode[struct {
		Reference string `json:"reference"`
		ImageURL  string `json:"image_url"`
		Numbers   []int  `json:"catechism_numbers"`
	}](t, expect(t, token, http.MethodGet, "/api/bible/daily?lang=es&date="+date, nil, http.StatusOK))
	if daily.Reference != "Lucas 1:46-47" || daily.ImageURL == "" || !slices.Equal(daily.Numbers, []int{2617, 721}) {
		t.Fatalf("the app shows %+v", daily)
	}
	calendar := decode[struct {
		Celebrations []struct {
			Name     string `json:"name"`
			RankName string `json:"rank_name"`
		} `json:"celebrations"`
	}](t, expect(t, token, http.MethodGet, "/api/calendar/"+date+"?lang=en", nil, http.StatusOK))
	if first := calendar.Celebrations[0]; first.Name != "Test feast" || first.RankName != "feast" {
		t.Fatalf("the calendar shows %+v", first)
	}

	expect(t, token, http.MethodPut, path, empty, http.StatusNoContent)
	after := curatedDays(t, token, date, date)[0]
	if after.Curated || after.Own != nil || !slices.Equal(after.VerseIDs, before[0].VerseIDs) || after.Celebrations[0].Name != before[0].Celebrations[0].Name {
		t.Fatalf("an emptied day must be as before: %+v", after)
	}
}

func TestCuratingADayRefusesWhatReadersCouldNotSee(t *testing.T) {
	token := adminToken(t)
	const path = "/api/curation/days/2030-10-11"
	day := func(change map[string]any) map[string]any {
		body := map[string]any{"verse_ids": []string{"JHN.3.16"}, "catechism_numbers": []int{458}, "image_id": "", "own_celebration": nil}
		maps.Copy(body, change)
		return body
	}
	celebration := func(names map[string]string, rank, color string) map[string]any {
		return day(map[string]any{"own_celebration": map[string]any{"names": names, "rank": rank, "color": color}})
	}
	all := map[string]string{"es": "a", "en": "b", "la": "c"}

	for name, c := range map[string]struct {
		body map[string]any
		want int
	}{
		"a verse nobody has":         {day(map[string]any{"verse_ids": []string{"JHN.3.99"}}), http.StatusUnprocessableEntity},
		"a paragraph that is not":    {day(map[string]any{"catechism_numbers": []int{2866}}), http.StatusUnprocessableEntity},
		"not a verse":                {day(map[string]any{"verse_ids": []string{"CCC.1"}}), http.StatusBadRequest},
		"verses of two books":        {day(map[string]any{"verse_ids": []string{"JHN.3.16", "LUK.1.46"}}), http.StatusBadRequest},
		"too many verses":            {day(map[string]any{"verse_ids": slices.Repeat([]string{"JHN.3.16"}, 31)}), http.StatusBadRequest},
		"an unknown picture":         {day(map[string]any{"image_id": "nope"}), http.StatusBadRequest},
		"a picture without a verse":  {day(map[string]any{"verse_ids": []string{}, "image_id": "rubens-assumption"}), http.StatusBadRequest},
		"a paragraph without verse":  {day(map[string]any{"verse_ids": []string{}}), http.StatusBadRequest},
		"a celebration without name": {celebration(map[string]string{"es": "a", "en": " ", "la": "c"}, "FEAST", "RED"), http.StatusBadRequest},
		"an unknown rank":            {celebration(all, "PARTY", "RED"), http.StatusBadRequest},
		"an unknown colour":          {celebration(all, "FEAST", "BLUE"), http.StatusBadRequest},
	} {
		if resp, raw := do(t, http.MethodPut, path, c.body, token); resp.StatusCode != c.want {
			t.Errorf("%s = %d, want %d (%s)", name, resp.StatusCode, c.want, raw)
		}
	}
	if got := curatedDays(t, token, "2030-10-11", "2030-10-11")[0]; got.Curated || got.Own != nil {
		t.Fatalf("a refused day was saved: %+v", got)
	}
	expect(t, token, http.MethodPut, "/api/curation/days/2030-13-40", day(nil), http.StatusBadRequest)
	expect(t, token, http.MethodGet, "/api/curation/days?from=2026-01-01&to=2027-12-31", nil, http.StatusBadRequest)
	expect(t, token, http.MethodGet, "/api/curation/days?from=2026-01-05&to=2026-01-01", nil, http.StatusBadRequest)
}

func TestCoverageTellsWhereTheContentEnds(t *testing.T) {
	token := adminToken(t)
	const date = "2030-11-05"
	t.Cleanup(func() {
		_, _ = testPool(t).Exec(context.Background(), `DELETE FROM daily_features WHERE feature_date = $1`, date)
	})
	expect(t, token, http.MethodPut, "/api/curation/days/"+date, map[string]any{
		"verse_ids": []string{"JHN.3.16"}, "catechism_numbers": []int{458}, "image_id": "", "own_celebration": nil,
	}, http.StatusNoContent)

	type coverage struct {
		To            string   `json:"to"`
		Curated       []string `json:"curated"`
		Pictures      []string `json:"pictures"`
		Readings      []string `json:"readings"`
		CalendarUntil string   `json:"calendar_until"`
	}
	got := decode[coverage](t, expect(t, token, http.MethodGet, "/api/curation/coverage?from=2030-11-01", nil, http.StatusOK))
	if got.To != "2031-10-31" || !slices.Equal(got.Curated, []string{date}) || len(got.Pictures) != 0 || got.CalendarUntil != "2030-12-31" {
		t.Fatalf("coverage = %+v", got)
	}
	// Seeded with the rest of the content.
	seeded := decode[coverage](t, expect(t, token, http.MethodGet, "/api/curation/coverage?from=2026-01-01", nil, http.StatusOK))
	if !slices.Contains(seeded.Readings, "2026-04-05") || !slices.Contains(seeded.Curated, "2026-04-05") {
		t.Fatalf("Easter 2026 is missing: %d readings, %d curated", len(seeded.Readings), len(seeded.Curated))
	}
	expect(t, token, http.MethodGet, "/api/curation/coverage?from=today", nil, http.StatusBadRequest)
}

type picture struct {
	ID           string   `json:"id"`
	Title        string   `json:"title"`
	Attribution  string   `json:"attribution"`
	License      string   `json:"license"`
	IsBackground bool     `json:"is_background"`
	URL          string   `json:"url"`
	Days         int      `json:"days"`
	LastDay      string   `json:"last_day"`
	SaintIDs     []string `json:"saint_ids"`
}

func pictures(t *testing.T, token string) map[string]picture {
	t.Helper()
	byID := map[string]picture{}
	for _, p := range decode[struct {
		Pictures []picture `json:"pictures"`
	}](t, expect(t, token, http.MethodGet, "/api/curation/pictures", nil, http.StatusOK)).Pictures {
		byID[p.ID] = p
	}
	return byID
}

func upload(t *testing.T, token string, width, height int, fields map[string]string) (int, []byte) {
	t.Helper()
	var body bytes.Buffer
	form := multipart.NewWriter(&body)
	for name, value := range fields {
		_ = form.WriteField(name, value)
	}
	if width > 0 {
		file, err := form.CreateFormFile("file", "picture.jpg")
		if err != nil {
			t.Fatal(err)
		}
		if err := jpeg.Encode(file, image.NewGray(image.Rect(0, 0, width, height)), nil); err != nil {
			t.Fatal(err)
		}
	}
	_ = form.Close()
	req, err := http.NewRequest(http.MethodPost, testServer.URL+"/api/curation/pictures", &body)
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("Content-Type", form.FormDataContentType())
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = resp.Body.Close() }()
	raw, _ := io.ReadAll(resp.Body)
	return resp.StatusCode, raw
}

func TestPictureLifecycle(t *testing.T) {
	token := adminToken(t)
	fields := map[string]string{
		"title": "La Resurrección (prueba)", "artist": "Itest", "license": "Public Domain",
		"attribution": "Itest (Public Domain)", "source_url": "https://example.com/a.jpg", "is_background": "true",
	}
	const date = "2030-10-12"
	t.Cleanup(func() {
		ctx, pool := context.Background(), testPool(t)
		_, _ = pool.Exec(ctx, `DELETE FROM daily_features WHERE feature_date = $1`, date)
		_, _ = pool.Exec(ctx, `DELETE FROM image_assets WHERE artist = 'Itest'`)
	})

	status, raw := upload(t, token, 1300, 900, fields)
	if status != http.StatusCreated {
		t.Fatalf("upload = %d (%s)", status, raw)
	}
	id := decode[picture](t, raw).ID
	made := pictures(t, token)[id]
	if !strings.HasPrefix(id, "la-resurreccion-prueba-") || made.Title != fields["title"] || !made.IsBackground ||
		!strings.HasSuffix(made.URL, "daily/"+id+"-600.jpg") || made.Days != 0 || made.SaintIDs == nil {
		t.Fatalf("the uploaded picture = %q %+v", id, made)
	}
	// The same title again is another picture, never a new file under a known address.
	if _, again := upload(t, token, 1300, 900, fields); decode[picture](t, again).ID == id {
		t.Fatal("two uploads share an id")
	}

	for name, c := range map[string]struct {
		width, height int
		change        map[string]string
	}{
		"no file":                  {0, 0, nil},
		"too narrow":               {500, 900, nil},
		"too narrow for the cover": {900, 900, nil},
		"too many pixels":          {9000, 9000, nil},
		"no title":                 {1300, 900, map[string]string{"title": " "}},
		"no credit":                {1300, 900, map[string]string{"attribution": ""}},
		"no licence":               {1300, 900, map[string]string{"license": ""}},
		"a link that runs":         {1300, 900, map[string]string{"source_url": "javascript:alert(1)"}},
	} {
		body := maps.Clone(fields)
		maps.Copy(body, c.change)
		if status, raw := upload(t, token, c.width, c.height, body); status != http.StatusBadRequest {
			t.Errorf("%s = %d, want 400 (%s)", name, status, raw)
		}
	}
	delete(fields, "is_background")
	if status, raw := upload(t, token, 700, 900, fields); status != http.StatusCreated {
		t.Errorf("a portrait of 700px = %d (%s)", status, raw)
	}

	path := "/api/curation/pictures/" + id
	edit := map[string]any{
		"title": "La Resurrección", "artist": "Itest", "source_url": "", "license": "CC BY 4.0", "license_url": "",
		"attribution": "Itest (CC BY 4.0)", "is_background": false,
	}
	expect(t, token, http.MethodPut, path, edit, http.StatusNoContent)
	if got := pictures(t, token)[id]; got.Title != "La Resurrección" || got.License != "CC BY 4.0" || got.IsBackground {
		t.Fatalf("after the edit = %+v", got)
	}
	expect(t, token, http.MethodPut, "/api/curation/pictures/nope", edit, http.StatusNotFound)
	edit["attribution"] = ""
	expect(t, token, http.MethodPut, path, edit, http.StatusBadRequest)

	expect(t, token, http.MethodPut, "/api/curation/days/"+date, map[string]any{
		"verse_ids": []string{"JHN.3.16"}, "catechism_numbers": []int{}, "image_id": id, "own_celebration": nil,
	}, http.StatusNoContent)
	if got := pictures(t, token)[id]; got.Days != 1 || got.LastDay != date {
		t.Fatalf("a used picture = %+v", got)
	}
	expect(t, token, http.MethodDelete, path, nil, http.StatusConflict)
	if !slices.Contains(testBucket.keys, "daily/"+id+"-1200.jpg") {
		t.Fatal("the files of a used picture were deleted")
	}

	expect(t, token, http.MethodPut, "/api/curation/days/"+date, map[string]any{
		"verse_ids": []string{}, "catechism_numbers": []int{}, "image_id": "", "own_celebration": nil,
	}, http.StatusNoContent)
	expect(t, token, http.MethodDelete, path, nil, http.StatusNoContent)
	expect(t, token, http.MethodDelete, path, nil, http.StatusNotFound)
	if slices.Contains(testBucket.keys, "daily/"+id+"-1200.jpg") {
		t.Fatal("the files of a deleted picture are still there")
	}
}

type curatedSaint struct {
	ID       string            `json:"id"`
	RomcalID string            `json:"romcal_id"`
	Role     string            `json:"role"`
	Born     *int              `json:"born"`
	Died     *int              `json:"died"`
	ImageID  string            `json:"image_id"`
	ImageURL string            `json:"image_url"`
	Name     string            `json:"name"`
	Names    map[string]string `json:"names"`
}

func curatedSaints(t *testing.T, token string) map[string]curatedSaint {
	t.Helper()
	byID := map[string]curatedSaint{}
	for _, s := range decode[struct {
		Saints []curatedSaint `json:"saints"`
	}](t, expect(t, token, http.MethodGet, "/api/curation/saints", nil, http.StatusOK)).Saints {
		byID[s.ID] = s
	}
	return byID
}

func TestSaintLifecycle(t *testing.T) {
	token := adminToken(t)
	id := fmt.Sprintf("SAINT.ITEST_%d", time.Now().UnixNano())
	t.Cleanup(func() {
		ctx, pool := context.Background(), testPool(t)
		_, _ = pool.Exec(ctx, `DELETE FROM text_documents WHERE entity_id = $1`, id)
		_, _ = pool.Exec(ctx, `DELETE FROM saints WHERE id = $1`, id)
	})

	seeded := curatedSaints(t, token)
	if s := seeded["SAINT.AUGUSTINE"]; s.Name == "" || len(s.Names) != 0 || s.RomcalID != "augustine_of_hippo_bishop" || s.ImageURL == "" {
		t.Fatalf("Augustine gets his name from the calendar: %+v", s)
	}
	if s := seeded["SAINT.ORIGEN"]; s.Names["es"] != "Orígenes" || s.Name != "Orígenes" || s.Role != "father" {
		t.Fatalf("Origen has his own name: %+v", s)
	}

	saint := func(change map[string]any) map[string]any {
		body := map[string]any{
			"romcal_id": "", "role": "saint", "born": 1905, "died": 1938, "image_id": "",
			"names": map[string]string{"es": "Santa Prueba", "en": "Saint Test", "la": "Sancta Probatio"},
		}
		maps.Copy(body, change)
		return body
	}
	create := saint(nil)
	create["id"] = id
	expect(t, token, http.MethodPost, "/api/curation/saints", create, http.StatusCreated)
	expect(t, token, http.MethodPost, "/api/curation/saints", create, http.StatusConflict)
	shown := decode[struct {
		Name string `json:"name"`
		Born int    `json:"born"`
	}](t, expect(t, token, http.MethodGet, "/api/saints/"+id+"?lang=la", nil, http.StatusOK))
	if shown.Name != "Sancta Probatio" || shown.Born != 1905 {
		t.Fatalf("the app shows %+v", shown)
	}

	path := "/api/curation/saints/" + id
	expect(t, token, http.MethodPut, path, saint(map[string]any{
		"romcal_id": "faustina_kowalska_virgin", "born": nil, "image_id": "teresa-of-avila",
		"names": map[string]string{"es": "", "en": "", "la": ""},
	}), http.StatusNoContent)
	got := curatedSaints(t, token)[id]
	if len(got.Names) != 0 || !strings.Contains(got.Name, "Faustina") || got.Born != nil || got.ImageID != "teresa-of-avila" {
		t.Fatalf("after the edit = %+v", got)
	}

	for name, body := range map[string]map[string]any{
		"no name anywhere":     saint(map[string]any{"names": map[string]string{"es": "Solo español"}}),
		"an unknown feast":     saint(map[string]any{"romcal_id": "nope"}),
		"an unknown role":      saint(map[string]any{"role": "pope"}),
		"dead before he lived": saint(map[string]any{"born": 1938, "died": 1905}),
		"an unknown picture":   saint(map[string]any{"image_id": "nope"}),
	} {
		if resp, raw := do(t, http.MethodPut, path, body, token); resp.StatusCode != http.StatusBadRequest {
			t.Errorf("%s = %d, want 400 (%s)", name, resp.StatusCode, raw)
		}
	}
	bad := saint(nil)
	bad["id"] = "saint faustina"
	expect(t, token, http.MethodPost, "/api/curation/saints", bad, http.StatusBadRequest)
	expect(t, token, http.MethodPut, "/api/curation/saints/SAINT.NOBODY", saint(nil), http.StatusNotFound)
}
