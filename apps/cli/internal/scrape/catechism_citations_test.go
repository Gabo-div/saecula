package scrape

import (
	"slices"
	"strings"
	"testing"
)

// Fixture mirrors the real vatican.va Spanish page for CCC 963-975: inline
// <a href> links to Vatican II / papal documents plus inline DS references.
const assumptionPage = `
<p align="left"><b>966</b> &quot;Finalmente, la Virgen Inmaculada [...] fue asunta
en cuerpo y alma a la gloria del cielo [...]&quot;
(<a href="/archive/hist_councils/ii_vatican_council/documents/vat-ii_const_19641121_lumen-gentium_sp.html">LG</a> 59;
cf. P&iacute;o XII, Const. apo. <i>Munificentissimus Deus</i>, 1 noviembre 1950: DS 3903).</p>
<p align="left"><b>967</b> &quot;miembro supereminente y del todo singular de la Iglesia&quot;
(<a href="/archive/hist_councils/ii_vatican_council/documents/vat-ii_const_19641121_lumen-gentium_sp.html">LG</a> 53).</p>
<p align="left"><b>971</b> (<i>Lc</i> 1, 48): &quot;La piedad de la Iglesia [...]&quot;
(<a href="/holy_father/paul_vi/apost_exhortations/documents/hf_p-vi_exh_19740202_marialis-cultus_sp.html">MC</a> 56).</p>
`

func TestParseCitationParagraphs(t *testing.T) {
	got := parseCitationParagraphs(assumptionPage)
	byNum := map[int]ParagraphCitations{}
	for _, pc := range got {
		byNum[pc.Number] = pc
	}
	if _, ok := byNum[966]; !ok {
		t.Fatalf("expected paragraph 966, got %v", got)
	}

	has := func(pc ParagraphCitations, typ, id string) bool {
		for _, c := range pc.Citations {
			if c.Type == typ && c.ID == id {
				return true
			}
		}
		return false
	}

	// LG 59 is a hyperlinked document.
	if !has(byNum[966], "document", "DOC.LG") {
		t.Errorf("966: missing DOC.LG citation, got %+v", byNum[966].Citations)
	}
	// Munificentissimus Deus cited by name in plain text.
	if !has(byNum[966], "document", "DOC.MUNIFICENTISSIMUS_DEUS") {
		t.Errorf("966: missing Munificentissimus Deus, got %+v", byNum[966].Citations)
	}
	// DS 3903 inline.
	if !has(byNum[966], "denzinger", "DS.3903") {
		t.Errorf("966: missing DS.3903, got %+v", byNum[966].Citations)
	}
	// MC (Marialis Cultus) — id from the href slug, reference number captured.
	if !has(byNum[971], "document", "DOC.marialis-cultus") {
		t.Errorf("971: missing DOC.marialis-cultus, got %+v", byNum[971].Citations)
	}
	// Lc 1,48 scripture (inline, no cf. lead-in).
	if !has(byNum[971], "scripture", "BIBLE.LUK.1.48") {
		t.Errorf("971: missing scripture LUK.1.48, got %+v", byNum[971].Citations)
	}
}

func TestExtractCitationsScripture(t *testing.T) {
	html := `<p>Los que pertenecen a Cristo deben confesar su fe (cf. Mt 10,32; Rom 10,9).</p>`
	cites := extractCitations(html)
	got := map[string]bool{}
	for _, c := range cites {
		got[c.ID] = true
	}
	for _, want := range []string{"BIBLE.MAT.10.32", "BIBLE.ROM.10.9"} {
		if !got[want] {
			t.Errorf("missing scripture %s in %+v", want, cites)
		}
	}
}

func TestExtractCitationsCyrilDisambiguated(t *testing.T) {
	// A qualified name must not also emit the bare, ambiguous alias: "Cyril of
	// Jerusalem" Contains "Cyril", but only the specific saint should survive.
	html := `<p>San Cirilo de Jerusal&eacute;n, Catequesis; San Cirilo de Alejandr&iacute;a.</p>`
	cites := extractCitations(html)
	got := map[string]bool{}
	for _, c := range cites {
		got[c.ID] = true
	}
	for _, want := range []string{"SAINT.CYRIL_JERUSALEM", "SAINT.CYRIL_ALEXANDRIA"} {
		if !got[want] {
			t.Errorf("missing %s in %+v", want, cites)
		}
	}
	if got["SAINT.CYRIL"] {
		t.Errorf("phantom SAINT.CYRIL emitted: %+v", cites)
	}
}

func TestMatchDictLongestWins(t *testing.T) {
	dict := map[string]string{"cyril": "X", "cyril of jerusalem": "Y"}
	out := matchDict(dict, "saint", "Cyril of Jerusalem wrote his catecheses")
	ids := map[string]bool{}
	for _, c := range out {
		ids[c.ID] = true
	}
	if !ids["Y"] || ids["X"] {
		t.Errorf("want only Y (most specific), got %+v", out)
	}
}

func TestExtractCitationsSaint(t *testing.T) {
	html := `<p>San Agust&iacute;n, <i>Confessiones</i>, 1,1,1; Santo Tom&aacute;s de Aquino.</p>`
	cites := extractCitations(html)
	got := map[string]bool{}
	for _, c := range cites {
		got[c.ID] = true
	}
	for _, want := range []string{"SAINT.AUGUSTINE", "WORK.AUGUSTINE.CONFESSIONES", "SAINT.THOMAS_AQUINAS"} {
		if !got[want] {
			t.Errorf("missing %s in %+v", want, cites)
		}
	}
}

func scriptureIDs(html string) []string {
	var ids []string
	for _, c := range extractCitations(html) {
		if c.Type == "scripture" {
			ids = append(ids, strings.TrimPrefix(c.ID, "BIBLE."))
		}
	}
	return ids
}

func TestExtractCitationsFollowsMisprintsToTheVerseMeant(t *testing.T) {
	for html, want := range map[string][]string{
		"más fuerte que la fuerza de los hombres&quot; (<i>1 Co</i> 2, 24-25).":    {"1CO.1.24", "1CO.1.25"},
		"con argumentos rabínicos (cf. <i>Mt</i> 2,25-27; <i>Jn</i> 7, 22)":        {"MRK.2.25", "MRK.2.26", "MRK.2.27", "JHN.7.22"},
		"llamadas el Testimonio (<i>Ex</i> 25, 169, pues contienen)":               {"EXO.25.16"},
		"según su voluntad (cf. <i>Est</i> 4,17c; <i>Pr</i> 21,1)":                 {"EST.4.102", "PRO.21.1"},
		"(S. Juan Crisóstomo, <i>hom. in 1 Co</i> 27,4)":                           nil,
		"un pueblo numeroso (<i>Gn</i> 45, 8;50, 20; cf <i>Tb</i> 2, 12-18 vulg.)": {"GEN.45.8"},
	} {
		if got := scriptureIDs(html); !slices.Equal(got, want) {
			t.Errorf("%s = %v, want %v", html, got, want)
		}
	}
}

// "AG" is the decree Ad gentes; "Ag" is Haggai.
func TestExtractCitationsTellsDocumentsFromBooks(t *testing.T) {
	if got := scriptureIDs("dones del Pueblo de Dios (cf <i>LG</i> 17; <i>AG</i> 7,23)"); got != nil {
		t.Errorf("AG 7,23 = %v, want nothing", got)
	}
	if got := scriptureIDs("el Templo (cf <i>Ag</i> 2,7)"); !slices.Equal(got, []string{"HAG.2.7"}) {
		t.Errorf("Ag 2,7 = %v, want HAG.2.7", got)
	}
	if got := scriptureIDs("fiel (cf <i>Os</i> 1-3; <i>Is</i> 54.62; <i>Jr</i> 2-3. 31)"); got != nil {
		t.Errorf("chapters cited whole = %v, want nothing", got)
	}
}

func TestExtractCitationsKnowsNamesFromOrdinaryWords(t *testing.T) {
	for html, want := range map[string][]string{
		"En los orígenes de la Iglesia, refrena tus deseos con caridad desinteresada": nil,
		"Al comienzo del Sermón de la Montaña, Jesús hace una advertencia solemne":    nil,
		"conceptus est de Spiritu Sancto; doctrinam de fide definit":                  nil,
		"(San Policarpo, <i>Epistula ad Philippenses</i> 5, 2)":                       {"SAINT.POLYCARP"},
		"(Orígenes, <i>Contra Celsum</i>, 2, 40)":                                     {"SAINT.ORIGEN", "WORK.ORIGEN.CONTRA_CELSUM"},
		"(San Basilio Magno, <i>Liber de Spiritu Sancto</i> 15, 36)":                  {"SAINT.BASIL", "WORK.BASIL.DE_SPIRITU_SANCTO"},
		"(Santa Teresa del Niño Jesús, <i>Lettre</i>)":                                {"SAINT.THERESE_LISIEUX"},
		"(San Ignacio de Loyola, <i>Ejercicios Espirituales</i>, 23)":                 nil,
		"(San Clemente Romano, <i>Epistula ad Corinthios</i> 7, 4)":                   {"SAINT.CLEMENT"},
		"Y santo Tomás Moro, poco antes de su martirio":                               nil,
		"Santo Tomás resume así las diferentes dimensiones del signo sacramental":     {"SAINT.THOMAS_AQUINAS"},
	} {
		var got []string
		for _, c := range extractCitations(html) {
			if c.Type == "saint" || c.Type == "work" {
				got = append(got, c.ID)
			}
		}
		slices.Sort(got)
		if !slices.Equal(got, want) {
			t.Errorf("%s = %v, want %v", html, got, want)
		}
	}
}
