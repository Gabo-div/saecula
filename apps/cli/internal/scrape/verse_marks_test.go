package scrape

import (
	"context"
	"encoding/json"
	"fmt"
	"regexp"
	"slices"
	"sort"
	"strings"
	"testing"

	"saecula/cli/internal/model"
)

type versePlace struct {
	Verse, Position int
	Label, Title    string
}

func placeOf(t *testing.T, v model.Verse) versePlace {
	t.Helper()
	p := versePlace{Verse: v.Number}
	if v.Metadata != nil {
		if err := json.Unmarshal(v.Metadata, &p); err != nil {
			t.Fatalf("%s: %v", v.Metadata, err)
		}
	}
	if p.Label == "" {
		p.Label = fmt.Sprint(p.Verse)
	}
	return p
}

// "17a (101) Mordecai", with "Title: " before the words that a title introduces, in
// the order the edition prints them.
func printedChapter(t *testing.T, verses []model.Verse) []string {
	t.Helper()
	verses = slices.Clone(verses)
	sort.SliceStable(verses, func(i, j int) bool {
		a, b := placeOf(t, verses[i]), placeOf(t, verses[j])
		if a.Position != b.Position {
			return a.Position < b.Position
		}
		if a.Verse != b.Verse {
			return a.Verse < b.Verse
		}
		return verses[i].Number < verses[j].Number
	})
	var out []string
	for _, v := range verses {
		p := placeOf(t, v)
		id := ""
		if fmt.Sprint(v.Number) != p.Label {
			id = fmt.Sprintf(" (%d)", v.Number)
		}
		title := ""
		if p.Title != "" {
			title = p.Title + ": "
		}
		out = append(out, p.Label+id+" "+title+v.Text)
	}
	return out
}

func ceeVerses(t *testing.T, slug, chapter string, markup ...string) []string {
	t.Helper()
	page := pageFetcher(`<title>x</title><div class="capitulo"><span class="numcap">` + chapter +
		`</span><span class="versiculos">` + strings.Join(markup, "\n") + `</span></div>`)
	got, err := NewCEEScraper(page).fetchBookPage(context.Background(), slug)
	if err != nil {
		t.Fatal(err)
	}
	return printedChapter(t, got.chapters[0].verses)
}

func ceeVerse(number, text string) string {
	return `<span class="numvers">` + number + `</span><span class="contenido">` + text + `</span>`
}

func TestCEEVerseMarkers(t *testing.T) {
	v := ceeVerse
	for name, tc := range map[string]struct {
		slug, chapter string
		markup        []string
		want          []string
	}{
		"a class with loose quotes": {"genesis", "32", []string{
			v("24", "Hizo pasar."),
			`«<span class="" numvers""="">25</span><span class="" contenido""="">Y Jacob se quedó solo.</span>»`,
			`«<span class=""numvers"">26</span><span class=""contenido"">Y viendo.</span>»`,
		}, []string{"24 Hizo pasar.", "25 Y Jacob se quedó solo.", "26 Y viendo."}},
		"the page pastes the chapter inside a verse": {"rut", "2", []string{
			v("1", "Tenía Noemí un pariente por parte de su marido."),
			"«<span class=\"\"numvers\"\">2</span><span class=\"\"contenido\"\">Rut, la moabita, dijo a Noemí: «¿Puedo ir a espigar?».Tenía Noemí un pariente por parte de su marido. \nRut, la moabita, dijo a Noemí: «¿Puedo ir a espigar?».\nNoemí respondió: «Sí, hija mía».\nMarchó Rut a recoger espigas. \nLlegó Booz.</span>»",
			v("3", "Marchó Rut a recoger espigas. "),
			v("4", "Llegó Booz."),
		}, []string{
			"1 Tenía Noemí un pariente por parte de su marido.",
			"2 Rut, la moabita, dijo a Noemí: «¿Puedo ir a espigar?». Noemí respondió: «Sí, hija mía».",
			"3 Marchó Rut a recoger espigas.", "4 Llegó Booz.",
		}},
		"the page pastes the start of a verse twice": {"numeros", "10", []string{
			`«<span class=""numvers"">35</span><span class=""contenido"">Cuando el Arca se ponía en marcha, decía Moisés:Cuando el Arca se ponía en marcha, decía Moisés:«Levántate, Señor».</span>»`,
		}, []string{"35 Cuando el Arca se ponía en marcha, decía Moisés:«Levántate, Señor»."}},
		"two verses in one": {"ezequiel", "48", []string{v("29", "Esta es la tierra."), v("30-31", "Estas serán las salidas."), v("32", "Por el lado este.")},
			[]string{"29 Esta es la tierra.", "30-31 (30) Estas serán las salidas.", "32 Por el lado este."}},
		"the halves of a verse": {"hechos-de-los-apostoles", "24", []string{v("6a", "Intentó profanar el templo."), v("6b", "[«apresamos]"), v("7", "[pero llegando]")},
			[]string{"6 Intentó profanar el templo. [«apresamos]", "7 [pero llegando]"}},
		"halves in another place": {"1-reyes", "11", []string{v("22", "El faraón."), v("25b", "Entonces Hadad."), v("23", "Dios le suscitó."), v("24", "Se le unieron."), v("25a", "Durante toda la vida."), v("26", "Jeroboán.")},
			[]string{"22 El faraón.", "25b (125) Entonces Hadad.", "23 Dios le suscitó.", "24 Se le unieron.", "25a (25) Durante toda la vida.", "26 Jeroboán."}},
		"verses in another place": {"isaias", "38", []string{v("6", "Te libraré."), v("21", "Isaías dijo."), v("22", "Ezequías dijo."), v("7", "Respondió Isaías.")},
			[]string{"6 Te libraré.", "21 Isaías dijo.", "22 Ezequías dijo.", "7 Respondió Isaías."}},
		"the prayers of Esther": {"ester", "4", []string{v("17", "Mardoqueo se alejó."), v("17a", "Mardoqueo oró así:"), v("17k", "La reina Ester."), v("17l", "Señor mío."), v("17s", "Pon en mi boca.")},
			[]string{"17 Mardoqueo se alejó.", "17a (101) Mardoqueo oró así:", "17k (112) La reina Ester.", "17l (114) Señor mío.", "17s (124) Pon en mi boca."}},
		"the two accounts of Esther before the king": {"ester", "5", []string{v("1", "Al tercer día."), v("2", "Vio a la reina."), v("1a", "Cuando terminó de orar."), v("2", "Y extendiendo el cetro."), v("2a", "Y ella le confesó."), v("3", "Entonces.")},
			[]string{"1 Al tercer día.", "2 Vio a la reina.", "1a (101) Cuando terminó de orar.", "2 (112) Y extendiendo el cetro.", "2a (113) Y ella le confesó.", "3 Entonces."}},
	} {
		t.Run(name, func(t *testing.T) {
			if got := ceeVerses(t, tc.slug, tc.chapter, tc.markup...); !slices.Equal(got, tc.want) {
				t.Fatalf("got  %q\nwant %q", got, tc.want)
			}
		})
	}
}

func TestNovaVulgataVerseMarkers(t *testing.T) {
	for name, tc := range map[string]struct {
		book, chapter, body string
		want                []string
	}{
		"a number inside the line": {"LUK", "11", "<br />24 Revertar in domum. 25 Et cum venerit.<br />26 Tunc vadit.",
			[]string{"24 Revertar in domum.", "25 Et cum venerit.", "26 Tunc vadit."}},
		"a verse the edition leaves out": {"MAT", "17", "<br />20 Dicit illis.<br />(21) 22 Conversantibus autem.",
			[]string{"20 Dicit illis.", "22 Conversantibus autem."}},
		"the number of a verse left out, at the end of the line": {"SIR", "1", "<br />18 religiositas custodiet<br />gaudium dabit.(19)<br />(20 Plenitudo sapientiae.<br />21 Omnem domum. ( 22 )<br />23 utraque.(24. 25)",
			[]string{"18 religiositas custodiet gaudium dabit.", "20 Plenitudo sapientiae.", "21 Omnem domum.", "23 utraque."}},
		"a number that lost its first digit": {"1CH", "11", "<br />39 Selec Ammonites,<br />0 Hira Iethraeus.<br />41 Urias.",
			[]string{"39 Selec Ammonites,", "40 Hira Iethraeus.", "41 Urias."}},
		"a first verse without its number": {"NUM", "1", "&nbsp;<br />&nbsp;Locutusque est Dominus.<br />2 Tollite summam.",
			[]string{"1 Locutusque est Dominus.", "2 Tollite summam."}},
		"a verse with two numberings": {"DAN", "3", "<br />90 Benedicite.<br />91 24 Tunc Nabuchodonosor.<br />92 25 Respondit.",
			[]string{"90 Benedicite.", "91 Tunc Nabuchodonosor.", "92 Respondit."}},
		"halves in another place": {"EZK", "40", "<br />42a Quattuor mensae.<br />43a Et labia.<br />42b super quas.<br />43b super mensas.<br />44 Et extra.",
			[]string{"42a (42) Quattuor mensae.", "43a (43) Et labia.", "42b (142) super quas.", "43b (143) super mensas.", "44 Et extra."}},
		"a letter inside the line": {"EST", "4", "<br />8 Exemplar quoque edicti. 8a “ Memor, inquit.<br />9 Regressus.",
			[]string{"8 Exemplar quoque edicti.", "8a (165) “ Memor, inquit.", "9 Regressus."}},
		"the dream of Mordecai": {"EST", "1", "<br />1a Anno secundo.<br />1b vir magnus.<br />1 Et fuit in diebus Asueri.<br />2 Quando sedit.",
			[]string{"1a (101) Anno secundo.", "1b (102) vir magnus.", "1 Et fuit in diebus Asueri.", "2 Quando sedit."}},
		"the prayer of Esther": {"EST", "4", "<br />17 Ivit itaque.<br />17n Esther quoque.<br />17p Et cecidit.<br />17q “ Deus Abraham.<br />17z Ego audivi.<br />17aa Ego audivi ex libris.<br />17gg Et nunc subveni.",
			[]string{"17 Ivit itaque.", "17n (112) Esther quoque.", "17p (154) Et cecidit.", "17q (114) “ Deus Abraham.", "17z (161) Ego audivi.", "17aa (116) Ego audivi ex libris.", "17gg (124) Et nunc subveni."}},
	} {
		t.Run(name, func(t *testing.T) {
			page := `<!--FINE TESTO--><p><b><a name="` + tc.chapter + `"> ` + tc.chapter + `</a></b>` + tc.body + `</p>`
			chapters, _, err := parseNVBook(page, NVBookURL(nvStemByCode[tc.book]))
			if err != nil {
				t.Fatal(err)
			}
			if got := printedChapter(t, chapters[0].Verses); !slices.Equal(got, tc.want) {
				t.Fatalf("got  %q\nwant %q", got, tc.want)
			}
		})
	}
}

func TestNovaVulgataBooksOfPsalms(t *testing.T) {
	page := `<a name="LIBER I (Psalmi 1-41)">LIBER I (Psalmi 1-41)</a><a href="#PSALMUS 1">1</a>
<p><a name="PSALMUS 41">PSALMUS 41</a><br />1 Magistro chori.<br />2 Beatus.</p>
<p><a name="LIBER II (Psalmi 42-72)">LIBER II (Psalmi 42-72)</a><br /><a href="#PSALMUS 42">42</a> <a href="#PSALMUS 43">43</a></p>
<p><a name="PSALMUS 42">PSALMUS 42</a><br />1 Magistro chori. Maskil.</p>`
	chapters, _, err := parseNVBook(page, NVBookURL("vt_psalmorum"))
	if err != nil {
		t.Fatal(err)
	}
	got := append(printedChapter(t, chapters[0].Verses), printedChapter(t, chapters[1].Verses)...)
	want := []string{"1 LIBER I (Psalmi 1-41): Magistro chori.", "2 Beatus.", "1 LIBER II (Psalmi 42-72): Magistro chori. Maskil."}
	if !slices.Equal(got, want) {
		t.Fatalf("got  %q\nwant %q", got, want)
	}
}

func TestUSFMTitles(t *testing.T) {
	for name, tc := range map[string]struct {
		usfm string
		want []string
	}{
		"who speaks": {"\\id SNG\n\\c 1\n\\v 1 The Song of songs.\n\\sp Beloved\n\\q1\n\\v 2 Let him kiss me",
			[]string{"1 The Song of songs.", "2 Beloved: Let him kiss me"}},
		"who speaks from the middle of a verse is left out": {"\\id SNG\n\\c 5\n\\sp Lover\n\\v 1 I have come.\n\\sp Friends\n\\q1 Eat, friends!\n\\sp Beloved\n\\v 2 I was asleep",
			[]string{"1 Lover: I have come. Eat, friends!", "2 Beloved: I was asleep"}},
		"a section, with a note": {"\\id DAG\n\\c 3\n\\v 23 They fell.\n\\s1 THE SONG\\f + \\fr 3:24 \\ft \\+bk The Song\\+bk* is an addition\\f*\n\\p\n\\v 24 They walked",
			[]string{"23 They fell.", "24 THE SONG: They walked"}},
		"verses that are left out": {"\\id SIR\n\\c 11\n\\v 14 Good things.\n\\v 15-16 \\f + \\fr 11:15-16 \\ft Verses 15 and 16 are omitted.\\f*\n\\v 17 The Lord’s gift",
			[]string{"14 Good things.", "17 The Lord’s gift"}},
		"a rule between two parts": {"\\id 2MA\n\\c 2\n\\v 18 as he promised.\n\\pc ———————\n\\v 19 Now the things",
			[]string{"18 as he promised.", "19 Now the things"}},
		"the letters of Psalm 119": {"\\id PSA\n\\c 119\n\\d ALEPH\n\\v 8 I will observe.\n\\d BETH\n\\v 9 How can",
			[]string{"8 ALEPH: I will observe.", "9 BETH: How can"}},
		"a book of psalms and a title that is verse 1": {"\\id PSA\n\\c 42\n\\ms1 BOOK 2\n\\d For the Chief Musician.\n\\v 1 As the deer",
			[]string{"0 (1) BOOK 2: For the Chief Musician.", "1 (2) As the deer"}},
		"a book of psalms and a title that no edition counts": {"\\id PSA\n\\c 90\n\\ms1 BOOK 4\n\\d A Prayer by Moses.\n\\v 1 Lord, you",
			[]string{"1 BOOK 4\nA Prayer by Moses.: Lord, you"}},
		"the prayers of Esther": {"\\id ESG\n\\c 4\n\\v 17 So Mordecai went.\n\\v 18 [He prayed.\n\\c 10\n\\v 4 [Mordecai said.",
			[]string{"17 So Mordecai went.", "18 (101) [He prayed."}},
	} {
		t.Run(name, func(t *testing.T) {
			if got := printedChapter(t, parseBook(t, tc.usfm)[0].Verses); !slices.Equal(got, tc.want) {
				t.Fatalf("got  %q\nwant %q", got, tc.want)
			}
		})
	}
}

// Every number of the sources became a verse: none is left inside the text of
// another one, and no two verses of an edition share an id.
func TestBiblesHaveNoGluedMarkers(t *testing.T) {
	digit := regexp.MustCompile(`\d`)
	heading := regexp.MustCompile(`LIBER [IV]+ \(|———|\b(Beloved|Lover|Friends|Brothers)$`)
	for _, file := range []string{"bible_cee.json", "bible_nova_vulgata.json", "bible_web_ce.json"} {
		for book, chapters := range loadBible(t, file) {
			for _, c := range chapters {
				ids := map[int]bool{}
				for _, v := range c.Verses {
					if ids[v.Number] {
						t.Errorf("%s: %s %d:%d twice", file, book, c.Number, v.Number)
					}
					ids[v.Number] = true
					typo := strings.Contains(v.Text, "insu7per") // so on the Holy See's page
					if (digit.MatchString(v.Text) && !typo) || heading.MatchString(v.Text) || v.Text == "" {
						t.Errorf("%s: %s %d:%d %s", file, book, c.Number, v.Number, v.Text)
					}
				}
			}
		}
	}
}

// The verses that an edition prints with letters are the same words as in the
// others.
func TestEstherAdditionsHaveTheSharedIDs(t *testing.T) {
	want := map[string]map[int]string{
		"bible_cee.json":          {112: "Y la reina Ester", 116: "Desde mi nacimiento", 124: "Pon en mi boca", 125: "Pero a nosotros sálvanos"},
		"bible_nova_vulgata.json": {112: "Esther quoque regina", 116: "Ego audivi ex libris maiorum meorum, Domine, quoniam tu omnes", 124: "Et nunc subveni orphanae", 125: "Nos autem libera"},
		"bible_web_ce.json":       {112: "And queen Esther", 116: "I have heard from my birth", 124: "Put harmonious speech", 125: "But deliver us"},
	}
	for file, verses := range want {
		i := slices.IndexFunc(loadBible(t, file)["EST"], func(c model.ChapterPayload) bool { return c.Number == 4 })
		chapter := loadBible(t, file)["EST"][i]
		for number, start := range verses {
			j := slices.IndexFunc(chapter.Verses, func(v model.Verse) bool { return v.Number == number })
			if j < 0 {
				t.Errorf("%s: no EST.4.%d", file, number)
			} else if !strings.HasPrefix(chapter.Verses[j].Text, start) {
				t.Errorf("%s: EST.4.%d = %q", file, number, chapter.Verses[j].Text)
			}
		}
	}
}
