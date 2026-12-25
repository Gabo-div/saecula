package bible

import (
	"cmp"
	"context"
	"encoding/json"
	"errors"
	"slices"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"saecula/canon"
	"saecula/db/gen"
)

// Verse is one localized verse of a chapter. The ID is the same in every edition;
// the chapter and the number are the ones its edition prints (0 for a psalm title
// that it does not count).
type Verse struct {
	EntityID      string `json:"entity_id"`
	Chapter       int    `json:"-"`
	Number        int    `json:"number"`
	Label         string `json:"label,omitempty"` // what is printed, when it is more than the number: "17a"
	Title         string `json:"title,omitempty"` // the heading over the verse
	Text          string `json:"text"`
	LanguageCode  string `json:"language_code"`
	TranslationID string `json:"translation_id"`
}

// SearchHit is one full-text match: the verse entity ID, its text and the place
// its edition prints it at.
type SearchHit struct {
	EntityID string
	Text     string
	Chapter  int
	Number   int
	Label    string
}

// Translation is one Bible edition present in the translation store.
type Translation struct {
	ID           string `json:"id"`
	LanguageCode string `json:"language_code"`
	VerseCount   int64  `json:"verse_count"`
}

// DailyFeature is a curated verse-of-the-day (one verse or a range), an
// optional background image, and optionally one or more Catechism paragraphs
// for a specific date.
type DailyFeature struct {
	VerseIDs         []string
	ImageURL         string
	Attribution      string
	CatechismNumbers []int
}

// CatechismParagraph is one numbered CCC paragraph's text in a language.
type CatechismParagraph struct {
	Number int    `json:"number"`
	Text   string `json:"text"`
}

// TextRepository abstracts the localized translation store for Bible reads.
type TextRepository interface {
	// ChapterCounts returns how many chapters each book has, keyed by USFM
	// code, in one edition (translationID) or language.
	ChapterCounts(ctx context.Context, lang, translationID string) (map[string]int64, error)
	// ChapterVerses returns every verse that the edition prints in book/chapter,
	// in its order. Empty translationID picks a default edition per verse.
	ChapterVerses(ctx context.Context, bookCode string, chapter int, lang, translationID string) ([]Verse, error)
	// VerseText returns a single verse by entity ID, or nil when absent.
	VerseText(ctx context.Context, entityID, lang, translationID string) (*Verse, error)
	// Translations lists every (translation, language) edition available.
	Translations(ctx context.Context) ([]Translation, error)
	// BookNames returns the source book titles keyed by USFM code for one
	// edition (translationID) or language, e.g. {"GEN": "Génesis"}.
	BookNames(ctx context.Context, lang, translationID string) (map[string]string, error)
	// DailyFeature returns the curated feature for a date (YYYY-MM-DD), or
	// nil when none is set (caller falls back to the built-in rotation).
	DailyFeature(ctx context.Context, date string) (*DailyFeature, error)
	// CatechismParagraphs returns the text of the given CCC paragraph numbers
	// in lang, in the requested order; numbers without a translation are
	// skipped.
	CatechismParagraphs(ctx context.Context, numbers []int, lang string) ([]CatechismParagraph, error)
	// SearchVerses full-text searches verse text, ranked by relevance. A pinned
	// translationID wins over lang; with both empty it searches every edition.
	SearchVerses(ctx context.Context, query, lang, translationID string, limit int) ([]SearchHit, error)
}

// ---------------------------------------------------------------------------
// PostgreSQL implementation of TextRepository
// ---------------------------------------------------------------------------

type PostgresTextRepository struct {
	q         *gen.Queries
	imageBase string
}

var _ TextRepository = (*PostgresTextRepository)(nil)

func NewPostgresTextRepository(pool *pgxpool.Pool, imageBase string) *PostgresTextRepository {
	return &PostgresTextRepository{q: gen.New(pool), imageBase: imageBase}
}

func (repo *PostgresTextRepository) ChapterVerses(ctx context.Context, bookCode string, chapter int, lang, translationID string) ([]Verse, error) {
	// A pinned translation wins over the UI language: the edition already
	// determines its own language, so filtering by lang too would return
	// nothing whenever they differ.
	rows, err := repo.q.ChapterVerses(ctx, gen.ChapterVersesParams{
		Prefix:        bookCode + ".",
		Chapter:       int32(chapter),
		TranslationID: translationID,
		Lang:          lang,
	})
	if err != nil {
		return nil, err
	}

	verses := make([]Verse, len(rows))
	position := make(map[string]int32, len(rows))
	for i, r := range rows {
		verses[i] = Verse{
			EntityID:      r.EntityID,
			LanguageCode:  r.LanguageCode,
			TranslationID: r.TranslationID,
			Text:          r.RawContent,
			Chapter:       int(r.Chapter),
			Number:        int(r.Verse),
			Label:         r.Label,
			Title:         r.Title,
		}
		position[r.EntityID] = r.Position
	}

	// A chapter printed in another order than the one of its numbers has the position
	// of each verse. The verses that share a number, the titles of a psalm and the
	// ones with letters, follow the number of their id.
	slices.SortFunc(verses, func(a, b Verse) int {
		_, _, idA, _ := canon.ParseVerseID(a.EntityID)
		_, _, idB, _ := canon.ParseVerseID(b.EntityID)
		return cmp.Or(cmp.Compare(position[a.EntityID], position[b.EntityID]), a.Number-b.Number, idA-idB)
	})
	return verses, nil
}

func (repo *PostgresTextRepository) VerseText(ctx context.Context, entityID, lang, translationID string) (*Verse, error) {
	// Same rule as ChapterVerses: a pinned translation overrides lang.
	r, err := repo.q.VerseText(ctx, gen.VerseTextParams{
		EntityID:      entityID,
		TranslationID: translationID,
		Lang:          lang,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &Verse{
		EntityID:      r.EntityID,
		LanguageCode:  r.LanguageCode,
		TranslationID: r.TranslationID,
		Text:          r.RawContent,
		Chapter:       int(r.Chapter),
		Number:        int(r.Verse),
	}, nil
}

func (repo *PostgresTextRepository) DailyFeature(ctx context.Context, date string) (*DailyFeature, error) {
	d, err := time.Parse("2006-01-02", date)
	if err != nil {
		return nil, err
	}
	row, err := repo.q.DailyFeature(ctx, d)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	nums := make([]int, len(row.CatechismNumbers))
	for i, n := range row.CatechismNumbers {
		nums[i] = int(n)
	}
	f := &DailyFeature{VerseIDs: row.VerseIds, CatechismNumbers: nums}
	// A linked catalog asset (image_asset_id set) carries relative variant keys;
	// build the URL with the configured base. Otherwise fall back to a legacy
	// full image_url (e.g. a raw --image entry).
	if key := pickVariantKey(row.Variants); key != "" {
		f.ImageURL = repo.imageBase + "/" + key
	} else if row.ImageUrl != nil {
		f.ImageURL = *row.ImageUrl
	}
	if row.Attribution != nil {
		f.Attribution = *row.Attribution
	}
	return f, nil
}

// pickVariantKey returns the best variant key (1200w, else 600w) from a JSONB
// {width: key} blob, or "" when absent or unparseable.
func pickVariantKey(raw []byte) string {
	if len(raw) == 0 {
		return ""
	}
	var v map[string]string
	if json.Unmarshal(raw, &v) != nil {
		return ""
	}
	if k := v["1200"]; k != "" {
		return k
	}
	return v["600"]
}

func (repo *PostgresTextRepository) CatechismParagraphs(ctx context.Context, numbers []int, lang string) ([]CatechismParagraph, error) {
	if len(numbers) == 0 {
		return nil, nil
	}
	nums32 := make([]int32, len(numbers))
	for i, n := range numbers {
		nums32[i] = int32(n)
	}
	rows, err := repo.q.CatechismParagraphsByNumbers(ctx, gen.CatechismParagraphsByNumbersParams{
		LanguageCode: lang,
		Column2:      nums32,
	})
	if err != nil {
		return nil, err
	}

	byNumber := make(map[int]string, len(rows))
	for _, r := range rows {
		byNumber[int(r.Num)] = r.RawContent
	}

	// Preserve the requested order (dates may list paragraphs out of order).
	out := make([]CatechismParagraph, 0, len(numbers))
	for _, n := range numbers {
		if text, ok := byNumber[n]; ok {
			out = append(out, CatechismParagraph{Number: n, Text: text})
		}
	}
	return out, nil
}

func (repo *PostgresTextRepository) SearchVerses(ctx context.Context, query, lang, translationID string, limit int) ([]SearchHit, error) {
	rows, err := repo.q.SearchVerses(ctx, gen.SearchVersesParams{
		TranslationID: translationID,
		Lang:          lang,
		Query:         query,
		Lim:           int32(limit),
	})
	if err != nil {
		return nil, err
	}
	hits := make([]SearchHit, len(rows))
	for i, r := range rows {
		hits[i] = SearchHit{EntityID: r.EntityID, Text: r.RawContent, Chapter: int(r.Chapter), Number: int(r.Verse), Label: r.Label}
	}
	return hits, nil
}

func (repo *PostgresTextRepository) Translations(ctx context.Context) ([]Translation, error) {
	// Only Bible editions: verse entity IDs are BOOK.CHAPTER.VERSE, which
	// excludes the Catechism (CCC.<n>) and any other non-verse text.
	rows, err := repo.q.BibleTranslations(ctx)
	if err != nil {
		return nil, err
	}
	translations := make([]Translation, len(rows))
	for i, r := range rows {
		translations[i] = Translation{ID: r.TranslationID, LanguageCode: r.LanguageCode, VerseCount: r.VerseCount}
	}
	return translations, nil
}

func (repo *PostgresTextRepository) ChapterCounts(ctx context.Context, lang, translationID string) (map[string]int64, error) {
	rows, err := repo.q.ChapterCounts(ctx, gen.ChapterCountsParams{TranslationID: translationID, Lang: lang})
	if err != nil {
		return nil, err
	}
	counts := make(map[string]int64, len(rows))
	for _, r := range rows {
		counts[r.Code] = int64(r.Chapters)
	}
	return counts, nil
}

func (repo *PostgresTextRepository) BookNames(ctx context.Context, lang, translationID string) (map[string]string, error) {
	rows, err := repo.q.BookNames(ctx, gen.BookNamesParams{TranslationID: translationID, Lang: lang})
	if err != nil {
		return nil, err
	}
	names := make(map[string]string, len(rows))
	for _, r := range rows {
		names[strings.TrimPrefix(r.EntityID, "BIBLE.")] = r.RawContent
	}
	return names, nil
}
