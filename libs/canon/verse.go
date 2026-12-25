package canon

import (
	"fmt"
	"strconv"
	"strings"
)

// Name is the catalog's name for the book in lang. The catalog has no Latin
// names, so Latin falls back to English.
func (b Book) Name(lang string) string {
	if lang == "es" {
		return b.NameES
	}
	return b.NameEN
}

// Reference writes a citation inside one chapter: "Juan 3:16", "Juan 3:16-18", or
// "Salmos 51" for its title, which has no number (0) in some editions.
func (b Book) Reference(lang string, chapter, first, last int) string {
	if last == 0 {
		return fmt.Sprintf("%s %d", b.Name(lang), chapter)
	}
	ref := fmt.Sprintf("%s %d:%d", b.Name(lang), chapter, first)
	if last != first {
		ref += fmt.Sprintf("-%d", last)
	}
	return ref
}

// ParseVerseID splits a BOOK.CHAPTER.VERSE entity id ("JHN.3.16").
func ParseVerseID(id string) (book string, chapter, verse int, ok bool) {
	parts := strings.Split(id, ".")
	if len(parts) != 3 {
		return "", 0, 0, false
	}
	chapter, errChapter := strconv.Atoi(parts[1])
	verse, errVerse := strconv.Atoi(parts[2])
	if errChapter != nil || errVerse != nil || chapter < 1 || verse < 1 {
		return "", 0, 0, false
	}
	return parts[0], chapter, verse, true
}
