package scrape

import "testing"

func TestParseVaticanParagraphs(t *testing.T) {
	// Shape mirrors vatican.va: a plain bold number, an anchored bold number,
	// an entity-spaced one (`<b>&nbsp;…</b>`), a font-wrapped one, a bold
	// number with a stray inline tag before the close (`<b>1928<i> </i></b>`),
	// a bare number after the <p> followed by a period, and one followed by a
	// space. A section heading and trailing navigation anchor must be trimmed.
	page := `
<p align="left"> <font size="3"> <b>27</b> El deseo de Dios est&aacute; inscrito.</font></p>
<p align="left"><b><a name="I">I. El deseo de Dios</a></b></p>
<p align="left"> <b> <a name="1601"> 1601</a></b> &quot;La alianza matrimonial&quot;.</p>
<p align="left"><b>&nbsp;2016</b> Los hijos de la Santa Madre Iglesia esperan la perseverancia.</p>
<p align="left"><b><font size="3">2551</font></b> Donde est&aacute; tu tesoro all&iacute; estar&aacute; tu coraz&oacute;n.</p>
<p align="left"><b>1928<i> </i></b>Societas iustitiam praestat socialem cum condiciones adimplet.</p>
<p align="left">1917. Corresponde a los que ejercen la autoridad reafirmar los valores.</p>
<p align="left">168 La Iglesia es la primera que cree, y así conduce, alimenta y sostiene mi fe.</p>
<p align="left"><b>2076</b> By his life Jesus attested the Decalogue. 2077 The gift of the Decalogue is bestowed from within the covenant.</p>
<p align="left"><a href="#top">Volver</a></p>
`
	got := parseVaticanParagraphs(page)
	want := map[int]string{
		27:   "El deseo de Dios está inscrito.",
		1601: "\"La alianza matrimonial\".",
		2016: "Los hijos de la Santa Madre Iglesia esperan la perseverancia.",
		2551: "Donde está tu tesoro allí estará tu corazón.",
		1928: "Societas iustitiam praestat socialem cum condiciones adimplet.",
		1917: "Corresponde a los que ejercen la autoridad reafirmar los valores.",
		168:  "La Iglesia es la primera que cree, y así conduce, alimenta y sostiene mi fe.",
		// A merged English block: 2076's text carries 2077 inline; splitMerged
		// separates them on the sequential number + capital.
		2076: "By his life Jesus attested the Decalogue.",
		2077: "The gift of the Decalogue is bestowed from within the covenant.",
	}
	if len(got) != len(want) {
		t.Fatalf("got %d paragraphs, want %d: %+v", len(got), len(want), got)
	}
	for _, p := range got {
		if want[p.OfficialNumber] != p.Text {
			t.Fatalf("paragraph %d = %q, want %q", p.OfficialNumber, p.Text, want[p.OfficialNumber])
		}
	}
}

func paragraphTexts(page string) map[int]string {
	texts := map[int]string{}
	for _, p := range parseVaticanParagraphs(page) {
		texts[p.OfficialNumber] = p.Text
	}
	return texts
}

func checkParagraphs(t *testing.T, page string, want map[int]string) {
	t.Helper()
	got := paragraphTexts(page)
	if len(got) != len(want) {
		t.Errorf("got %d paragraphs, want %d: %q", len(got), len(want), got)
	}
	for number, text := range want {
		if got[number] != text {
			t.Errorf("paragraph %d = %q, want %q", number, got[number], text)
		}
	}
}

// The heading of what follows is not the end of the paragraph before it.
func TestParagraphsEndAtTheNextHeading(t *testing.T) {
	t.Run("in bold, wherever the bold tag is", func(t *testing.T) {
		checkParagraphs(t, `
<p align="left"> <font size="3"> <b>55</b> Esta revelaci&oacute;n no fue interrumpida.</font></p>
<blockquote><p align="left"> <font size="3"> &laquo;Reiteraste tu alianza a los hombres&raquo;.</font></p></blockquote>
<p align="left"> <font size="3"> <b>La alianza con No&eacute;</b> </font> </p>
<p align="left"> <font size="3"> <b>56</b> Dios decide salvar a la humanidad.</font></p>
<p align="left"><b> &laquo; Evangelizare divitias Christi &raquo; </b>(<i>Eph </i> 3,8)</p>
<p align="left"><b>57</b> Este orden.</p>`,
			map[int]string{
				55: "Esta revelación no fue interrumpida. «Reiteraste tu alianza a los hombres».",
				56: "Dios decide salvar a la humanidad.",
				57: "Este orden.",
			})
	})

	t.Run("in plain text, as the English edition prints them", func(t *testing.T) {
		checkParagraphs(t, `
<p class=MsoNormal>58 The covenant with Noah remains in force.</p>
<p class=MsoNormal>God chooses Abraham</p>
<p class=MsoNormal>59 God calls Abram from his country and his kindred. <br> . . . continued in apostolic succession</p>
<p class=MsoNormal>60 The people descended from Abraham will be the root.</p>
<p class=MsoNormal>II. CHRIST'S REDEMPTIVE DEATH IN GOD'S PLAN</p>
<p class=MsoNormal>&quot;Jesus handed over according to the definite plan of God&quot;</p>
<p class=MsoNormal>61 The patriarchs and the prophets are honoured as saints.</p>
<p class=MsoNormal>&quot;One Body&quot;</p>
<p class=MsoNormal>62 God formed Israel as his people by freeing them.</p>
<p class=MsoNormal>Who belongs to the Catholic Church?</p>
<p class=MsoNormal>63 Israel is the priestly people of God, the first to hear.</p>
<p class=MsoNormal>IN BRIEF</p>`,
			map[int]string{
				58: "The covenant with Noah remains in force.",
				59: "God calls Abram from his country and his kindred.",
				60: "The people descended from Abraham will be the root.",
				61: "The patriarchs and the prophets are honoured as saints.",
				62: "God formed Israel as his people by freeing them.",
				63: "Israel is the priestly people of God, the first to hear.",
			})
	})

	t.Run("but not a last line that belongs to it", func(t *testing.T) {
		checkParagraphs(t, `
<p class=MsoNormal>2559 Humility is the foundation of prayer.</p>
<p class=MsoNormal>&quot;Man is a beggar before God.&quot;</p>
<p class=MsoNormal>2744 Nothing is equal to prayer.</p>
<p class=MsoNormal>Those who pray are certainly saved; those who do not pray are certainly damned</p>
<p class=MsoNormal>2745 Prayer and Christian life</p>
<p class=MsoNormal>are inseparable</p>`,
			map[int]string{
				2559: `Humility is the foundation of prayer. "Man is a beggar before God."`,
				2744: "Nothing is equal to prayer. Those who pray are certainly saved; those who do not pray are certainly damned",
				2745: "Prayer and Christian life are inseparable",
			})
	})
}

func TestParagraphsKeepTheirLists(t *testing.T) {
	checkParagraphs(t, `
<p align="left"><b>126</b> En la formaci&oacute;n de los evangelios se distinguen tres etapas:</p>
<p align="left">1. <i>La vida de Jes&uacute;s</i>. La Iglesia mantiene firmemente que son hist&oacute;ricos.</p>
<p align="left">2. <i>La tradici&oacute;n oral</i>. Los ap&oacute;stoles predicaron lo que &Eacute;l hab&iacute;a dicho.</p>
<p align="left"><b>127</b> El Evangelio (<a name="x">cuadriforme</a>) ocupa un lugar &uacute;nico.</p>`,
		map[int]string{
			126: "En la formación de los evangelios se distinguen tres etapas: 1. La vida de Jesús . La Iglesia mantiene firmemente que son históricos. 2. La tradición oral . Los apóstoles predicaron lo que Él había dicho.",
			127: "El Evangelio ( cuadriforme ) ocupa un lugar único.",
		})
}

// Both carry numbers of their own that are not paragraphs.
func TestParagraphsAreNotFootnotesNorOldVersions(t *testing.T) {
	checkParagraphs(t, `
<p class=MsoNormal>334 In the meantime, the Church benefits from the angels.</p>
<p class=MsoNormal>2267 Recourse to the death penalty is inadmissible.</p>
<p><b>Previous version:</b></p>
<p align="left"><b>2267</b> The traditional teaching, on the contrary, did not exclude recourse to it.</p>
<b><a name=$1PJ href=#-1PJ>334</a></b> St. Augustine, Serm. 96, 7, 9: PL 38, 588; St. Ambrose, De virg. 18, 118: PL 16.`,
		map[int]string{
			334:  "In the meantime, the Church benefits from the angels.",
			2267: "Recourse to the death penalty is inadmissible.",
		})
}

// Paragraph 1471 has a heading inside, and the English 2759 prints the Our
// Father in bold.
func TestParagraphsKeepTheirInnerHeading(t *testing.T) {
	checkParagraphs(t, `
<p align="left"><b>1471</b> La doctrina de las indulgencias en la Iglesia.</p>
<p align="left"><b>Qu&eacute; son las indulgencias</b></p>
<p align="left">&quot;La indulgencia es la remisi&oacute;n de la pena temporal&quot;.</p>
<p align="left">&quot;La indulgencia es parcial o plenaria&quot;.</p>
<p align="left"><b>Las penas del pecado</b></p>
<p align="left"><b>1472</b> Para entender esta doctrina.</p>
<p class=MsoNormal>2759 The Church has retained St. Matthew's text:</p>
<p class=MsoNormal><b style='mso'>Our Father who art in heaven, deliver us from evil.</b></p>
<p class=MsoNormal>2760 Very early on, liturgical usage concluded the prayer with a doxology.</p>`,
		map[int]string{
			1471: `La doctrina de las indulgencias en la Iglesia. Qué son las indulgencias "La indulgencia es la remisión de la pena temporal". "La indulgencia es parcial o plenaria".`,
			1472: "Para entender esta doctrina.",
			2759: "The Church has retained St. Matthew's text: Our Father who art in heaven, deliver us from evil.",
			2760: "Very early on, liturgical usage concluded the prayer with a doxology.",
		})
}

// The English edition runs three headings into the line above them.
func TestParagraphsDropHeadingsRunIntoTheirLastLine(t *testing.T) {
	checkParagraphs(t, `
<p class=MsoNormal>1152 They prefigure and anticipate the glory of heaven. Words
and actions</p>
<p class=MsoNormal>1153 A sacramental celebration is a meeting of God's children.</p>`,
		map[int]string{
			1152: "They prefigure and anticipate the glory of heaven.",
			1153: "A sacramental celebration is a meeting of God's children.",
		})
}
