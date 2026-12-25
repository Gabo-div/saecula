package scrape

import (
	"archive/zip"
	"bytes"
	"context"
	"fmt"
	"io"
	"regexp"
	"strings"
	"time"

	"saecula/canon"
	"saecula/cli/internal/model"
)

// World English Bible, Catholic Edition (WEB-CE) — public domain, from
// ebible.org. Distributed as one USFM zip (one .usfm file per book), so
// there is nothing to HTML-scrape: fetch the archive once and parse the
// standard USFM markers.
//
//	\id GEN …        book id
//	\c 3             chapter
//	\v 16 For God…   verse (text may continue on following \q/\p lines)
//	\w word|strong=… inline word markup (keep the word, drop the attribute)
//	\f … \f*         footnote (dropped), \x … \x* cross-reference (dropped)
//	\s1 \ms1 \sp     heading, book of psalms, who speaks: the title of the next verse
//
// Its verses get the ids of the CEE Spanish and keep their own numbers, see
// webMoves. The Catholic edition ships the Greek Esther/Daniel under the USFM
// codes ESG and DAG; both are mapped onto the canon's EST/DAN.
const (
	WEBZipURL        = "https://ebible.org/Scriptures/eng-web-c_usfm.zip"
	WEBLanguageCode  = "en"
	WEBTranslationID = "web_ce"
)

// webCodeAlias maps the WEB-CE USFM book codes that differ from the canon.
var webCodeAlias = map[string]string{
	"ESG": "EST", // Greek Esther
	"DAG": "DAN", // Greek Daniel
}

var (
	usfmNote   = regexp.MustCompile(`(?s)\\(f|fe|x)\b.*?\\(f|fe|x)\*`)
	usfmAttrib = regexp.MustCompile(`\|[^\\]*`)              // |strong="…" (and any other attributes)
	usfmMarker = regexp.MustCompile(`\\\+?[a-z0-9]+(\*| ?)`) // \w \w* \p \q1 \nd \nd* …, and the space that ends an opening one
	usfmWS     = regexp.MustCompile(`\s+`)
	usfmTitle  = regexp.MustCompile(`^\\(?:s1|ms1|sp|d) (.*)`)
)

// WEBScraper downloads and parses the WEB-CE USFM archive. Fetcher injected.
type WEBScraper struct {
	fetcher Fetcher
}

func NewWEBScraper(fetcher Fetcher) *WEBScraper {
	return &WEBScraper{fetcher: fetcher}
}

// ScrapeBible downloads the USFM zip and returns ONE document holding the
// whole Bible. progress (optional) receives one line per book.
func (s *WEBScraper) ScrapeBible(ctx context.Context, progress func(string)) (*model.Document, error) {
	report := func(msg string) {
		if progress != nil {
			progress(msg)
		}
	}
	report("downloading the WEB-CE USFM archive…")

	body, err := fetchWithRetry(ctx, s.fetcher, WEBZipURL, cccFetchAttempts, cccRetryDelay)
	if err != nil {
		return nil, fmt.Errorf("fetch %s: %w", WEBZipURL, err)
	}
	raw, err := io.ReadAll(body)
	_ = body.Close()
	if err != nil {
		return nil, fmt.Errorf("read archive: %w", err)
	}
	zr, err := zip.NewReader(bytes.NewReader(raw), int64(len(raw)))
	if err != nil {
		return nil, fmt.Errorf("open zip: %w", err)
	}

	// Index the archive by canonical book code.
	byCode := make(map[string]*zip.File, len(zr.File))
	for _, f := range zr.File {
		if !strings.HasSuffix(f.Name, ".usfm") {
			continue
		}
		code, err := usfmBookCode(f)
		if err != nil {
			return nil, fmt.Errorf("%s: %w", f.Name, err)
		}
		byCode[code] = f
	}

	doc := &model.Document{
		Type:          model.TypeBible,
		LanguageCode:  WEBLanguageCode,
		TranslationID: WEBTranslationID,
		SourceURL:     WEBZipURL,
		ScrapedAt:     time.Now().UTC().Format(time.RFC3339),
	}

	for i, book := range canon.Books {
		f, ok := byCode[book.Code]
		if !ok {
			report(fmt.Sprintf("[%d/%d] %s: not in the WEB-CE archive, skipped", i+1, len(canon.Books), book.Code))
			continue
		}
		name, chapters, err := parseUSFMBook(f)
		if err != nil {
			return nil, fmt.Errorf("%s (%s): %w", book.Code, f.Name, err)
		}

		payload := model.BookPayload{
			Code:      book.Code,
			Slug:      book.Slug,
			Name:      name,
			NameEN:    book.NameEN,
			NameES:    book.NameES,
			Testament: book.Testament,
			StartYear: book.StartYear,
			EndYear:   book.EndYear,
			Era:       book.Era,
			Chapters:  chapters,
		}
		doc.Books = append(doc.Books, payload)

		verses := 0
		for _, c := range chapters {
			verses += len(c.Verses)
		}
		report(fmt.Sprintf("[%d/%d] %s (%s): %d chapters, %d verses",
			i+1, len(canon.Books), book.Code, book.NameEN, len(chapters), verses))
	}

	if len(doc.Books) == 0 {
		return nil, fmt.Errorf("no books scraped")
	}
	return doc, nil
}

// webBookCode is the canon's code for the book an \id line names.
func webBookCode(id string) string {
	code := strings.ToUpper(strings.Fields(id)[0])
	if alias, ok := webCodeAlias[code]; ok {
		return alias
	}
	return code
}

// usfmBookCode reads the book of the \id line.
func usfmBookCode(f *zip.File) (string, error) {
	rc, err := f.Open()
	if err != nil {
		return "", err
	}
	defer func() { _ = rc.Close() }()
	raw, err := io.ReadAll(rc)
	if err != nil {
		return "", err
	}
	for _, line := range strings.Split(string(raw), "\n") {
		if rest, ok := strings.CutPrefix(strings.TrimSpace(line), `\id `); ok {
			return webBookCode(rest), nil
		}
	}
	return "", fmt.Errorf("no \\id marker")
}

// parseUSFMBook turns one book's USFM into chapters. \c starts a chapter,
// \v starts a verse; every other line's text continues the current verse
// (poetry lines, wrapped prose). Footnotes and inline markup are stripped.
//
// A heading is the title of the verse it stands before; the five that stand inside
// a verse of the Song of Songs are left out. \d is a psalm's title, which can be a
// verse of its own, or a letter of the alphabet in Psalm 119.
func parseUSFMBook(f *zip.File) (string, []model.ChapterPayload, error) {
	rc, err := f.Open()
	if err != nil {
		return "", nil, err
	}
	defer func() { _ = rc.Close() }()
	raw, err := io.ReadAll(rc)
	if err != nil {
		return "", nil, err
	}

	var (
		name, book string
		verses     []usfmVerse
		chapter    int
		vnum       int
		vbuf       strings.Builder
		title      string // of the next verse
		vtitle     string // of the current one
	)
	flushVerse := func() {
		if text := cleanUSFM(vbuf.String()); vnum != 0 && chapter != 0 && text != "" {
			verses = append(verses, usfmVerse{chapter, vnum, text, vtitle})
		}
		vnum = 0
		vbuf.Reset()
	}

	for _, line := range strings.Split(string(raw), "\n") {
		line = strings.TrimSpace(line)
		heading := usfmTitle.FindStringSubmatch(line)
		switch {
		case strings.HasPrefix(line, `\id `):
			book = webBookCode(line[4:])
		case strings.HasPrefix(line, `\h `):
			name = strings.TrimSpace(line[3:])
		case strings.HasPrefix(line, `\c `):
			flushVerse()
			chapter, _, _ = splitLeadingNumber(strings.TrimSpace(line[3:]))
		case strings.HasPrefix(line, `\d `) && book == "PSA" && titleVerses(chapter) > 0:
			verses = append(verses, usfmVerse{chapter, 0, cleanUSFM(heading[1]), title})
			title = ""
		case heading != nil:
			title = strings.TrimSpace(title + "\n" + cleanUSFM(heading[1]))
		case strings.HasPrefix(line, `\pc `): // a rule between two parts
		case strings.HasPrefix(line, `\v `):
			flushVerse()
			number, rest, _ := strings.Cut(strings.TrimSpace(line[3:]), " ")
			n, _, ok := parseVerseMark(number) // "15-16" is two verses left out
			if !ok {
				continue
			}
			vnum, vtitle, title = n, title, ""
			vbuf.WriteString(rest)
		default:
			if vnum != 0 {
				if cleanUSFM(line) != "" {
					title = ""
				}
				vbuf.WriteByte(' ')
				vbuf.WriteString(line)
			}
		}
	}
	flushVerse()

	if len(verses) == 0 {
		return "", nil, fmt.Errorf("no verses parsed")
	}
	return name, shareNumbers(book, verses), nil
}

// cleanUSFM strips footnotes, cross-references and inline markup, leaving
// plain verse text.
func cleanUSFM(s string) string {
	s = usfmNote.ReplaceAllString(s, "")
	s = usfmAttrib.ReplaceAllString(s, "")
	s = usfmMarker.ReplaceAllString(s, "")
	return strings.TrimSpace(usfmWS.ReplaceAllString(s, " "))
}
