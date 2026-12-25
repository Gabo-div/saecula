package scrape

import (
	"context"
	"fmt"
	"html"
	"io"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"saecula/cli/internal/model"
)

// Catechism of the Catholic Church, Spanish and Latin editions, from the Holy
// See's own site (vatican.va). Every numbered paragraph opens with a bold
// number — `<b>27</b> El deseo…` — across the same ~100 section pages the
// English edition uses. The page stems (p1s1c1, prologue, …) are identical in
// every language, so the complete list is taken once from the Spanish index
// and each stem is fetched with the target language's suffix.
const (
	vatPromulgatedYr = 1992 // Fidei Depositum
	cccFetchAttempts = 3
	cccRetryDelay    = 2 * time.Second
)

// Shared HTML-cleaning patterns.
var (
	cccTagRe = regexp.MustCompile(`<[^>]+>`)
	cccWsRe  = regexp.MustCompile(`\s+`)
	cccSupRe = regexp.MustCompile(`(?is)<sup.*?</sup>`)
)

type vatLangCfg struct {
	base          string         // page base URL
	suffix        string         // appended to each pageRe capture ("" if it captures the whole filename)
	pageRe        *regexp.Regexp // extracts content-page names from the index
	translationID string
	sourceURL     string
}

// The Spanish and Latin editions share the pXsYcZ page scheme (the same stems
// in each language); English uses a flat __PN.HTM sequence — hence a per-edition
// page regex. All three number their paragraphs the same way (bold, 1–2865).
var vatConfigs = map[string]vatLangCfg{
	"en": {
		base:          "https://www.vatican.va/archive/ENG0015/",
		suffix:        "",
		pageRe:        regexp.MustCompile(`(?i)href=["']?(__P[0-9A-Z]+\.HTM)`),
		translationID: "ccc_vatican_en",
		sourceURL:     "https://www.vatican.va/archive/ENG0015/_INDEX.HTM",
	},
	"es": {
		base:          "https://www.vatican.va/archive/catechism_sp/",
		suffix:        "_sp.html",
		pageRe:        regexp.MustCompile(`(?i)href="([a-z0-9_-]+)_sp\.html`),
		translationID: "ccc_vatican_es",
		sourceURL:     "https://www.vatican.va/archive/catechism_sp/index_sp.html",
	},
	"la": {
		base:          "https://www.vatican.va/archive/catechism_lt/",
		suffix:        "_lt.htm",
		pageRe:        regexp.MustCompile(`(?i)href="([a-z0-9_-]+)_lt\.htm`),
		translationID: "ccc_vatican_la",
		sourceURL:     "https://www.vatican.va/archive/catechism_lt/index_lt.htm",
	},
}

// VaticanCatechismScraper extracts one language edition. Scripture
// cross-references are inline citations on the source and are not resolved to
// verse IDs here. If a scrape drops one of the 2865 paragraphs, inspect its
// marker on the source page and widen vatBoldNumRe.
type VaticanCatechismScraper struct {
	fetcher Fetcher
	lang    string
	cfg     vatLangCfg
}

func NewVaticanCatechismScraper(fetcher Fetcher, lang string) (*VaticanCatechismScraper, error) {
	cfg, ok := vatConfigs[lang]
	if !ok {
		return nil, fmt.Errorf("unsupported Vatican catechism language %q (want en, es or la)", lang)
	}
	return &VaticanCatechismScraper{fetcher: fetcher, lang: lang, cfg: cfg}, nil
}

var (
	// A paragraph opens with its number in bold. The source pads the bold tag
	// inconsistently: plain (`<b>27</b>`), anchored (`<b> <a name="1601">
	// 1601</a></b>`), entity-spaced (`<b>&nbsp;2016</b>`), font-wrapped
	// (`<b><font size="3">2551</font></b>`) or with a stray inline tag before
	// the close (`<b>1928<i> </i></b>`) — so whitespace, &nbsp;, and the inline
	// tags actually seen (i/font/a) are tolerated on either side of the digits.
	// Some paragraphs lost their bold tag and open with a bare number right
	// after the <p>, possibly wrapped in inline formatting and followed by a
	// period instead of a space (`<p align="left">1917. …`, `<p …>168 …`); that
	// is the second alternative and is range-guarded when parsed.
	vatBoldNumRe   = regexp.MustCompile(`(?i)<b[^>]*>(?:\s|&nbsp;|&#160;|<i>|</i>|<font[^>]*>|</font>|<a[^>]*>|</a>)*(\d+)(?:\s|&nbsp;|&#160;|<i>|</i>|<font[^>]*>|</font>|<a[^>]*>|</a>)*</b>|<p[^>]*>(?:\s*<[a-z][^>]*>)*\s*(\d{1,4})[.\s]`)
	vatMaxNumber   = 2865 // last CCC paragraph; guards the bare-number fallback
	vatLongestList = 20   // a number up to this one, late in the book, counts items of a list
	// The page navigation and footer: in-page fragment links (href="#top"),
	// sibling-page links (href=__PN.HTM, English), or the copyright line.
	vatCutRe = regexp.MustCompile(`(?i)<hr|<a[^>]*href=["']?(?:#|__P)|Copyright`)
	// The English pages list their footnotes at the end, numbered in bold.
	vatFootnotes = "<b><a name=$"

	// A heading is a <p> that opens in bold or with a named anchor.
	vatHeadingRe = regexp.MustCompile(`(?i)<p[^>]*>(?:\s|&nbsp;|<[^>]+>)*?(?:<b\b[^>]*>(?:\s|&nbsp;|<[^>]+>)*[^\s\d<]|<a\s+name)`)
	// The English edition prints most of them as plain text, so there a heading
	// is told by its wording: a part of the outline, or a short last line
	// without a full stop.
	vatBlockRe   = regexp.MustCompile(`(?i)</?(?:p|blockquote|div|table|tr|td|center|h\d|li|ul|ol|br)\b[^>]*>`)
	vatOutlineRe = regexp.MustCompile(`^(?:IN BRIEF|(?:ARTICLE|Article|SECTION|CHAPTER|PART)\b)`)
	vatRomanRe   = regexp.MustCompile(`^[IVX]+\b\.*(.*)$`)
	vatTitleRe   = regexp.MustCompile(`^(?:[A-Z"]|\. \. \.)`)
	vatStopRe    = regexp.MustCompile(`[.!?:;,'")\]]$`)
	vatQuotedRe  = regexp.MustCompile(`^\. \. \.|(?:\. \. \."?|\?|[^.!?;:,]")$`)

	// The paragraphs whose own text goes on after a bold line: 1471 asks "What is
	// an indulgence?" and the English 2759 prints the Our Father in bold.
	vatInnerHeading = map[int]bool{1471: true, 2759: true}
	// The headings the English edition runs into the last line of a paragraph.
	vatGluedHeadings = []string{
		" Words and actions",
		" the obligation of the Decalogue",
		" The social duty of religion and the right to religious freedom",
	}

	// The letters that introduce the Catechism, with sections numbered from 1.
	vatFrontMatterRe = regexp.MustCompile(`^(?:aposcons|lettera)`)
)

func (s *VaticanCatechismScraper) ScrapeCatechism(ctx context.Context, progress func(string)) (*model.Document, error) {
	stems, err := s.stems(ctx)
	if err != nil {
		return nil, err
	}
	progress(fmt.Sprintf("%d content pages listed", len(stems)))

	// Keep the longest text seen for each number. A number can appear more than
	// once — as a real paragraph and as a short cross-reference or a bold
	// footnote in the front matter ("1 Jn 17,3"); the real paragraph is always
	// the longest, so length breaks the tie deterministically.
	best := map[int]model.CatechismParagraph{}
	for _, stem := range stems {
		url := s.cfg.base + stem + s.cfg.suffix
		body, err := fetchWithRetry(ctx, s.fetcher, url, cccFetchAttempts, cccRetryDelay)
		if err != nil {
			// The page decomposition differs slightly across editions (e.g. a
			// section split into extra pages in one language only). A stem that
			// doesn't exist here is skipped; other failures still abort.
			if strings.Contains(err.Error(), "404") {
				progress(fmt.Sprintf("%-16s (not in this edition)", stem))
				continue
			}
			return nil, fmt.Errorf("fetch %s: %w", stem, err)
		}
		raw, err := io.ReadAll(body)
		_ = body.Close()
		if err != nil {
			return nil, fmt.Errorf("read %s: %w", stem, err)
		}

		found := 0
		for _, p := range parseVaticanParagraphs(string(raw)) {
			if ex, ok := best[p.OfficialNumber]; !ok || len(p.Text) > len(ex.Text) {
				if !ok {
					found++
				}
				best[p.OfficialNumber] = p
			}
		}
		if found > 0 {
			progress(fmt.Sprintf("%-16s %4d paragraphs", stem, found))
		}
	}

	if len(best) == 0 {
		return nil, fmt.Errorf("no paragraphs parsed — source layout may have changed")
	}
	paragraphs := make([]model.CatechismParagraph, 0, len(best))
	for _, p := range best {
		paragraphs = append(paragraphs, p)
	}
	sort.Slice(paragraphs, func(i, j int) bool {
		return paragraphs[i].OfficialNumber < paragraphs[j].OfficialNumber
	})

	end := int64(vatPromulgatedYr)
	return &model.Document{
		Type:          model.TypeCatechism,
		LanguageCode:  s.lang,
		TranslationID: s.cfg.translationID,
		StartYear:     vatPromulgatedYr,
		EndYear:       &end,
		Era:           "Modern",
		SourceURL:     s.cfg.sourceURL,
		ScrapedAt:     time.Now().UTC().Format(time.RFC3339),
		Paragraphs:    paragraphs,
	}, nil
}

// stems lists the de-duplicated content-page stems (without the language
// suffix) from this edition's own table of contents. Editions paginate a few
// sections differently, so each language's stems come from its own index.
// The closing quote is omitted from the pattern because some pages are only
// linked with a #fragment anchor.
func (s *VaticanCatechismScraper) stems(ctx context.Context) ([]string, error) {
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
		if strings.EqualFold(stem, "index") || vatFrontMatterRe.MatchString(stem) || seen[stem] {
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

// parseVaticanParagraphs extracts every `<b>27</b> … text …` block from one
// page: text runs from a bold number to the next bold number, trimmed at the
// next section heading or navigation anchor.
func parseVaticanParagraphs(page string) []model.CatechismParagraph {
	// Drop footnote superscripts first (the English edition puts anchored
	// footnote marks inline, which would otherwise cut paragraphs short).
	var out []model.CatechismParagraph
	seen := map[int]bool{}
	for _, c := range paragraphChunks(cccSupRe.ReplaceAllString(page, "")) {
		// A page that keeps the old version of a paragraph prints it second.
		if seen[c.number] {
			continue
		}
		text := cleanVaticanText(withoutHeadings(c.html), c.number)
		if text == "" {
			continue
		}
		// Bare-number matches also catch scripture-reference lists on the
		// front-matter pages ("1 Jn 17,3"); a real paragraph is never that
		// short, so require substance before trusting an unbolded number.
		if c.bare && len(text) < 40 {
			continue
		}
		seen[c.number] = true
		out = append(out, model.CatechismParagraph{OfficialNumber: c.number, Text: text})
	}
	return splitMerged(out)
}

// paragraphChunk is the HTML of one numbered paragraph.
type paragraphChunk struct {
	number int
	bare   bool // its number lost the bold tag
	html   string
}

// paragraphChunks cuts a page at the numbers of its paragraphs. Each chunk ends
// at the next number, at a marked heading or at the page navigation.
func paragraphChunks(page string) []paragraphChunk {
	if i := strings.Index(page, vatFootnotes); i >= 0 {
		page = page[:i]
	}

	var chunks []paragraphChunk
	last, start := 0, 0
	finish := func(end int) {
		if len(chunks) == 0 {
			return
		}
		rest := page[start:end]
		if cut := vatCutRe.FindStringIndex(rest); cut != nil {
			rest = rest[:cut[0]]
		}
		headings := vatHeadingRe.FindAllStringIndex(rest, 2)
		if vatInnerHeading[last] && len(headings) > 0 {
			headings = headings[1:]
		}
		if len(headings) > 0 {
			rest = rest[:headings[0][0]]
		}
		chunks[len(chunks)-1].html = rest
	}
	for _, loc := range vatBoldNumRe.FindAllStringSubmatchIndex(page, -1) {
		digits, bare := loc[2:4], loc[2] < 0
		if bare {
			digits = loc[4:6]
		}
		number, err := strconv.Atoi(page[digits[0]:digits[1]])
		if err != nil || number < 1 || number > vatMaxNumber {
			continue
		}
		// "1. The allegorical sense": an item of a list inside a paragraph.
		if number <= vatLongestList && last > vatLongestList {
			continue
		}
		finish(loc[0])
		chunks = append(chunks, paragraphChunk{number: number, bare: bare})
		last, start = number, loc[1]
	}
	finish(len(page))
	return chunks
}

// withoutHeadings drops from the end of a paragraph the headings of what follows
// that only their wording gives away.
func withoutHeadings(chunk string) string {
	var lines []string
	for _, block := range vatBlockRe.Split(chunk, -1) {
		if line := plainText(block); line != "" {
			lines = append(lines, line)
		}
	}
	for i := 1; i < len(lines); i++ {
		if opensSection(lines[i]) {
			lines = lines[:i]
			break
		}
	}
	for n := len(lines); n > 1 && isTitle(lines[n-1], lines[n-2]); n-- {
		lines = lines[:n-1]
	}
	text := strings.Join(lines, " ")
	for _, heading := range vatGluedHeadings {
		text = strings.TrimSuffix(text, heading)
	}
	return text
}

// opensSection recognizes the outline: "IN BRIEF", "ARTICLE 1", "II. GOD REVEALS
// HIS NAME".
func opensSection(line string) bool {
	if vatOutlineRe.MatchString(line) {
		return true
	}
	m := vatRomanRe.FindStringSubmatch(line)
	if m == nil {
		return false
	}
	letters, capitals := 0, 0
	for _, r := range m[1] {
		if unicode.IsLetter(r) {
			letters++
		}
		if unicode.IsUpper(r) {
			capitals++
		}
	}
	return letters > 0 && capitals*10 > letters*7
}

// isTitle recognizes a heading printed as plain text by its length and by the
// full stop it lacks. A quote or a question has to be shorter still. The line
// before must be finished, or this is only the rest of it.
func isTitle(line, before string) bool {
	if len(line) >= 110 || strings.Contains(line, ";") || !vatTitleRe.MatchString(line) {
		return false
	}
	if len(before) < 110 && !vatStopRe.MatchString(before) {
		return false
	}
	return !vatStopRe.MatchString(line) || (len(line) < 75 && vatQuotedRe.MatchString(line))
}

// splitMerged separates the few English paragraphs the source runs together in
// one block, where paragraph N's cleaned text carries its successor inline
// (`…of the Decalogue. 2077 The gift…`). It splits only on the exact next
// number (N+1) immediately followed by a capitalised word, so scripture
// citations, dates, and counts — which are never the sequential next number —
// can't trigger a false split.
func splitMerged(ps []model.CatechismParagraph) []model.CatechismParagraph {
	out := make([]model.CatechismParagraph, 0, len(ps))
	for _, p := range ps {
		cur := p
		for cur.OfficialNumber < vatMaxNumber {
			marker := " " + strconv.Itoa(cur.OfficialNumber+1) + " "
			idx := strings.Index(cur.Text, marker)
			if idx < 0 {
				break
			}
			after := strings.TrimSpace(cur.Text[idx+len(marker):])
			if r, _ := utf8.DecodeRuneInString(after); !unicode.IsUpper(r) {
				break
			}
			head := strings.TrimSpace(cur.Text[:idx])
			if head == "" {
				break
			}
			out = append(out, model.CatechismParagraph{OfficialNumber: cur.OfficialNumber, Text: head})
			cur = model.CatechismParagraph{OfficialNumber: cur.OfficialNumber + 1, Text: after}
		}
		out = append(out, cur)
	}
	return out
}

func plainText(chunk string) string {
	chunk = cccTagRe.ReplaceAllString(chunk, " ")
	chunk = html.UnescapeString(chunk)
	return strings.TrimSpace(cccWsRe.ReplaceAllString(chunk, " "))
}

func cleanVaticanText(chunk string, number int) string {
	chunk = plainText(chunk)
	chunk = strings.TrimSpace(strings.TrimPrefix(chunk, strconv.Itoa(number)))
	// Some pages put the number's trailing period outside the bold tag
	// ("<b>422</b>. text"), leaving a dangling ". " once the number is gone.
	// Strip it, but not a real list item ("1. ") or an ellipsis ("...").
	if strings.HasPrefix(chunk, ". ") {
		chunk = strings.TrimSpace(chunk[2:])
	}
	return chunk
}
