package scrape

import (
	"context"
	"fmt"
	"io"
	"regexp"
	"slices"
	"sort"
	"strings"
	"unicode"
	"unicode/utf8"
)

// Citation is one normalized reference found in a Catechism paragraph.
// ID is the canonical, language-agnostic key (e.g. "BIBLE.MAT.10.32",
// "DOC.lumen-gentium", "SAINT.AUGUSTINE", "DS.3903", "COUNCIL.TRENT").
type Citation struct {
	Type  string `json:"type"` // scripture|document|denzinger|saint|work|council|liturgical|creed
	ID    string `json:"id"`
	Label string `json:"label,omitempty"` // human-readable name/title when known
	Ref   string `json:"ref,omitempty"`   // article/paragraph number or work reference
}

// ParagraphCitations is every citation found in one numbered paragraph.
type ParagraphCitations struct {
	Number    int        `json:"number"`
	Citations []Citation `json:"citations"`
}

// CatechismCitations is the citation scrape output for one language edition.
type CatechismCitations struct {
	LanguageCode  string               `json:"language_code"`
	TranslationID string               `json:"translation_id"`
	SourceURL     string               `json:"source_url"`
	Paragraphs    []ParagraphCitations `json:"paragraphs"`
}

// VaticanCatechismCitationsScraper extracts the citation apparatus (inline
// links and inline references) from one vatican.va edition. It intentionally
// shares the fetch/page infrastructure with the content scraper but keeps its
// own parser: it preserves <a href> links and citation patterns instead of
// reducing every paragraph to plain text.
type VaticanCatechismCitationsScraper struct {
	fetcher Fetcher
	lang    string
	cfg     vatLangCfg
}

func NewVaticanCatechismCitationsScraper(fetcher Fetcher, lang string) (*VaticanCatechismCitationsScraper, error) {
	cfg, ok := vatConfigs[lang]
	if !ok {
		return nil, fmt.Errorf("unsupported Vatican catechism language %q (want en, es or la)", lang)
	}
	return &VaticanCatechismCitationsScraper{fetcher: fetcher, lang: lang, cfg: cfg}, nil
}

// ScrapeCitations fetches every content page and returns the per-paragraph
// citations, keeping the richest match when a paragraph appears twice (a real
// paragraph always carries more citations than a stray cross-reference).
func (s *VaticanCatechismCitationsScraper) ScrapeCitations(ctx context.Context, progress func(string)) (*CatechismCitations, error) {
	stems, err := s.stems(ctx)
	if err != nil {
		return nil, err
	}
	progress(fmt.Sprintf("%d content pages listed", len(stems)))

	best := map[int]ParagraphCitations{}
	for _, stem := range stems {
		url := s.cfg.base + stem + s.cfg.suffix
		body, err := fetchWithRetry(ctx, s.fetcher, url, cccFetchAttempts, cccRetryDelay)
		if err != nil {
			if strings.Contains(err.Error(), "404") {
				continue
			}
			return nil, fmt.Errorf("fetch %s: %w", url, err)
		}
		raw, err := io.ReadAll(body)
		_ = body.Close()
		if err != nil {
			return nil, fmt.Errorf("read %s: %w", url, err)
		}

		for _, pc := range parseCitationParagraphs(string(raw)) {
			if ex, ok := best[pc.Number]; !ok || len(pc.Citations) > len(ex.Citations) {
				best[pc.Number] = pc
			}
		}
	}

	if len(best) == 0 {
		return nil, fmt.Errorf("no citations parsed — source layout may have changed")
	}
	out := &CatechismCitations{
		LanguageCode:  s.lang,
		TranslationID: s.cfg.translationID,
		SourceURL:     s.cfg.sourceURL,
		Paragraphs:    make([]ParagraphCitations, 0, len(best)),
	}
	for _, pc := range best {
		out.Paragraphs = append(out.Paragraphs, pc)
	}
	sort.Slice(out.Paragraphs, func(i, j int) bool { return out.Paragraphs[i].Number < out.Paragraphs[j].Number })
	return out, nil
}

// stems lists the content-page stems for this edition (same scheme as the
// content scraper: each language reads its own table of contents).
func (s *VaticanCatechismCitationsScraper) stems(ctx context.Context) ([]string, error) {
	body, err := fetchWithRetry(ctx, s.fetcher, s.cfg.sourceURL, cccFetchAttempts, cccRetryDelay)
	if err != nil {
		return nil, fmt.Errorf("fetch index: %w", err)
	}
	defer func() { _ = body.Close() }()
	raw, err := io.ReadAll(body)
	if err != nil {
		return nil, fmt.Errorf("read index: %w", err)
	}

	var out []string
	seen := map[string]bool{}
	for _, m := range s.cfg.pageRe.FindAllStringSubmatch(string(raw), -1) {
		stem := m[1]
		if strings.EqualFold(stem, "index") || seen[stem] {
			continue
		}
		seen[stem] = true
		out = append(out, stem)
	}
	if len(out) == 0 {
		return nil, fmt.Errorf("no pages found in table of contents")
	}
	return out, nil
}

// ---------------------------------------------------------------------------
// Parsing
// ---------------------------------------------------------------------------

// linkRe captures an anchor and its href. href captures double-quoted URLs.
var linkRe = regexp.MustCompile(`(?is)<a[^>]*href="([^"]+)"[^>]*>(.*?)</a>`)

// tagRe strips every HTML tag (used to derive the plain text).
var tagRe = regexp.MustCompile(`<[^>]+>`)

// supRe drops footnote superscript markers that would otherwise stick to the
// text ("text<sup>1</sup>").
var supRe = regexp.MustCompile(`(?is)<sup.*?</sup>`)

// cfGroupRe captures an inline citation list led by cf./see: "cf. Mt 10,32;
// Rom 10,9" up to the closing parenthesis or sentence end.
var cfGroupRe = regexp.MustCompile(`(?i)\b(?:cf\.?|see)\s+([^;)\n]{2,160}(?:;[^;)\n]{2,160})*)`)

// inlineScriptureRe finds a "book chapter,verse" phrase anywhere in the text,
// e.g. "(Lc 1, 48)" or "(2 Tm 1, 12)". Resolution succeeds only for real book
// names, so lookalikes ("cap 1, 1") are skipped. "Is 54.62" is two chapters.
var inlineScriptureRe = regexp.MustCompile(`(?i)(^|[\s(;])((?:[1-3][\s.])?[a-záéíóúñü]{2,}(?:[\s.][a-záéíóúñü]{2,}){0,2})\s+(\d{1,3})\s*(?:,|\.\s)\s*(\d{1,3}[a-z]?(?:[-–—]\d{1,3})?)`)

// dsRe captures a Denzinger-Schönmetzer reference: "DS 3903".
var dsRe = regexp.MustCompile(`(?i)\bDS\s+(\d+)`)

// parseCitationParagraphs reads the numbered paragraphs of a page (cut like the
// content scraper does) from their raw HTML, so links survive.
func parseCitationParagraphs(page string) []ParagraphCitations {
	var out []ParagraphCitations
	for _, c := range paragraphChunks(page) {
		// Skip the front-matter cross-reference lists: a real paragraph's chunk
		// carries text before any citation, so require some meat.
		if len(tagRe.ReplaceAllString(c.html, "")) < 40 {
			continue
		}
		cites := extractCitations(c.html)
		if len(cites) == 0 {
			continue
		}
		out = append(out, ParagraphCitations{Number: c.number, Citations: cites})
	}
	return out
}

// extractCitations pulls every normalized citation from one paragraph chunk.
func extractCitations(html string) []Citation {
	var cites []Citation
	seen := map[string]bool{}
	dedupe := func(c Citation) {
		key := c.Type + "|" + c.ID + "|" + c.Ref
		if !seen[key] {
			seen[key] = true
			cites = append(cites, c)
		}
	}

	// 1. Hyperlinked documents — the anchor text + href encode the source.
	for _, m := range linkRe.FindAllStringSubmatchIndex(html, -1) {
		href := strings.TrimSpace(html[m[2]:m[3]])
		anchor := strings.TrimSpace(tagRe.ReplaceAllString(html[m[4]:m[5]], ""))
		anchor = strings.TrimSpace(supRe.ReplaceAllString(anchor, ""))
		anchor = strings.TrimSpace(regexp.MustCompile(`\s+`).ReplaceAllString(anchor, " "))
		if anchor == "" || strings.HasPrefix(href, "#") || strings.HasPrefix(href, "/img/") {
			continue
		}
		// The reference number follows the closing anchor tag ("LG 59").
		ref := numberAfterLink(html[m[1]:])
		if doc, ok := vat2Docs[strings.ToUpper(anchor)]; ok {
			dedupe(Citation{Type: "document", ID: doc.ID, Label: doc.Title, Ref: ref})
			continue
		}
		if id, ok := canonicalDocID(href); ok {
			dedupe(Citation{Type: "document", ID: id, Label: anchor, Ref: ref})
		}
	}

	// 2. Plain text for the regex/dictionary passes.
	text := tagRe.ReplaceAllString(html, " ")
	text = htmlDecode(text)
	text = strings.TrimSpace(regexp.MustCompile(`\s+`).ReplaceAllString(text, " "))

	// 3. Scripture — cf. lists and inline "book chapter,verse" phrases resolved
	// to per-verse universal IDs.
	for _, m := range cfGroupRe.FindAllStringSubmatch(text, -1) {
		for _, seg := range strings.Split(m[1], ";") {
			for _, id := range resolveScripture(seg) {
				dedupe(Citation{Type: "scripture", ID: "BIBLE." + id, Label: strings.TrimSpace(seg)})
			}
		}
	}
	for _, m := range inlineScriptureRe.FindAllStringSubmatch(text, -1) {
		seg := strings.TrimSpace(m[2] + " " + m[3] + "," + m[4])
		for _, id := range resolveScripture(seg) {
			dedupe(Citation{Type: "scripture", ID: "BIBLE." + id})
		}
	}

	// 4. Denzinger.
	for _, m := range dsRe.FindAllStringSubmatch(text, -1) {
		dedupe(Citation{Type: "denzinger", ID: "DS." + m[1], Ref: m[1]})
	}

	// 5. Papal and other documents cited by name in plain text (not linked).
	for key, id := range papalDocIDs {
		if containsWord(text, key) {
			dedupe(Citation{Type: "document", ID: id, Label: id})
		}
	}

	// 6. Saints and their works, councils, liturgical texts — dictionary
	// substring matches (robust across name variants and editions), keeping
	// only the most specific alias per group.
	saints := matchDict(saintIDs, "saint", text)
	cites = append(cites, saints...)
	for _, work := range matchDict(workIDs, "work", text) {
		byAuthor := slices.ContainsFunc(saints, func(saint Citation) bool { return wroteIt(saint.ID, work.ID) })
		// 173 cites it alone: its author is named in 172.
		if byAuthor || work.ID == "WORK.IRENAEUS.ADVERSUS_HAERESES" {
			cites = append(cites, work)
		}
	}
	cites = append(cites, matchDict(councilIDs, "council", text)...)
	cites = append(cites, matchDict(liturgicalIDs, "liturgical", text)...)
	return cites
}

// matchDict returns one citation per dictionary key found in text, keeping only
// the most specific match: when a matched key's folded form is a substring of
// another matched key's, the shorter (less specific) one is dropped. Without
// this, a bare alias like "cyril" would Contains-match inside "cyril of
// jerusalem" and emit a second, ambiguous citation next to the real one. A key
// with no id only keeps a shorter one from matching.
func matchDict(dict map[string]string, typ, text string) []Citation {
	folded := citationKey(text)
	names := foldName(text)
	type match struct{ folded, id string }
	var matched []match
	for key, id := range dict {
		fk := citationKey(key)
		found := strings.Contains(folded, fk)
		if typ == "saint" || typ == "work" {
			found = found && hasName(names, fk, typ == "saint")
		}
		if found {
			matched = append(matched, match{fk, id})
		}
	}
	seenID := map[string]bool{}
	var out []Citation
	for i, a := range matched {
		subsumed := false
		for j, b := range matched {
			if i != j && a.folded != b.folded && strings.Contains(b.folded, a.folded) {
				subsumed = true
				break
			}
		}
		if subsumed || a.id == "" || seenID[a.id] {
			continue
		}
		seenID[a.id] = true
		out = append(out, Citation{Type: typ, ID: a.id, Label: a.folded})
	}
	return out
}

// misprintedCitations maps what the Spanish edition prints, without spaces, to
// the citation it stands for: the verses printed do not exist and the Latin
// edition or the text quoted tells the right ones. The app corrects its links
// with the same list (bibleCitations.ts).
var misprintedCitations = map[string]string{
	"1Co2,24-25": "1 Co 1,24-25",
	"Dt6,59":     "Dt 6,5",
	"Ex25,169":   "Ex 25,16",
	"Mc3,31-55":  "Mc 3,31-35",
	"Mt2,25-27":  "Mc 2,25-27",
	"Qo14,9":     "Si 14,9",
	"Sal14,9-10": "Sal 24,9-10",
	"Est4,17c":   "Est 4,102", // the id of that lettered verse
	"1Co27,4":    "",          // a homily of Saint John Chrysostom
	"Tb2,12-18":  "",          // verses only the old Vulgate has
}

// documentSiglumRe tells "AG 7,23", the decree Ad gentes, from "Ag 2,7", Haggai.
var documentSiglumRe = regexp.MustCompile(`^[A-Z]{2,} `)

// hasName reports whether text has name as whole words, the last with a capital if
// asked: "Orígenes" is a Father of the Church and "los orígenes" is not.
func hasName(text, name string, capital bool) bool {
	lower := strings.ToLower(text)
	lastWord := strings.LastIndex(name, " ") + 1
	for from := 0; ; {
		i := strings.Index(lower[from:], name)
		if i < 0 {
			return false
		}
		i += from
		from = i + len(name)
		before, _ := utf8.DecodeLastRuneInString(text[:i])
		initial, _ := utf8.DecodeRuneInString(text[i+lastWord:])
		after, _ := utf8.DecodeRuneInString(text[from:])
		if !unicode.IsLetter(before) && !unicode.IsLetter(after) && (!capital || unicode.IsUpper(initial)) {
			return true
		}
	}
}

// wroteIt pairs "WORK.IGNATIUS.AD_ROMANOS" with "SAINT.IGNATIUS_ANTIOCH". Many
// titles are ordinary words ("de fide"), so a work counts only next to its author.
func wroteIt(saint, work string) bool {
	author := strings.Split(work, ".")[1]
	if author == "JOHN_CROSS" {
		author = "JOHN_OF_THE_CROSS"
	}
	return strings.Contains(saint, author)
}

// resolveScripture resolves one inline scripture segment ("Mt 10,32" /
// "Mt 10:32") into universal verse ids, tolerating failures.
func resolveScripture(seg string) []string {
	seg = citationPrefix.ReplaceAllString(strings.TrimSpace(seg), "")
	if meant, ok := misprintedCitations[strings.ReplaceAll(seg, " ", "")]; ok {
		seg = meant
	}
	if seg == "" || documentSiglumRe.MatchString(seg) {
		return nil
	}
	if ids, err := ExpandReferenceES(seg, nil); err == nil && len(ids) > 0 {
		return ids
	}
	if ids, err := ExpandReference(seg, "", nil); err == nil && len(ids) > 0 {
		return ids
	}
	return nil
}

// numberAfterLink returns the number immediately following a closing anchor
// tag ("...LG</a> 59" -> "59"), or "".
func numberAfterLink(rest string) string {
	rest = strings.TrimLeft(rest, " \t\n\r")
	if rest == "" {
		return ""
	}
	end := 0
	for end < len(rest) && rest[end] >= '0' && rest[end] <= '9' {
		end++
	}
	return rest[:end]
}

// containsWord reports whether a dictionary key appears in the text as a
// substring. Keys are folded, so the text is folded for the match too.
func containsWord(text, key string) bool {
	return strings.Contains(citationKey(text), citationKey(key))
}

// htmlDecode replaces the common HTML entities found on vatican.va pages.
func htmlDecode(s string) string {
	for _, ent := range []struct{ from, to string }{
		{"&aacute;", "á"}, {"&eacute;", "é"}, {"&iacute;", "í"},
		{"&oacute;", "ó"}, {"&uacute;", "ú"}, {"&ntilde;", "ñ"},
		{"&uuml;", "ü"}, {"&Aacute;", "Á"}, {"&Eacute;", "É"},
		{"&Iacute;", "Í"}, {"&Oacute;", "Ó"}, {"&Uacute;", "Ú"},
		{"&Ntilde;", "Ñ"}, {"&Uuml;", "Ü"},
		{"&quot;", "\""}, {"&laquo;", "«"}, {"&raquo;", "»"},
		{"&#x201c;", "\""}, {"&#x201d;", "\""}, {"&#x2018;", "'"}, {"&#x2019;", "'"},
		{"&nbsp;", " "}, {"&#160;", " "}, {"&amp;", "&"},
	} {
		s = strings.ReplaceAll(s, ent.from, ent.to)
	}
	return s
}
