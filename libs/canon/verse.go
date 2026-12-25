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
	return b.PrintedReference(lang, chapter, Label(first, ""), Label(last, ""))
}

// PrintedReference is Reference for verses as an edition prints them, which can be
// with letters: "Ester 4:17k-17m".
func (b Book) PrintedReference(lang string, chapter int, first, last string) string {
	ref := fmt.Sprintf("%s %d", b.Name(lang), chapter)
	if last == "" {
		return ref
	}
	ref += ":" + first
	if last != first {
		ref += "-" + last
	}
	return ref
}

// Label is what an edition prints for a verse: its label, or else its number, which
// is 0 for the title of a psalm that it does not count.
func Label(number int, label string) string {
	if label == "" && number > 0 {
		return strconv.Itoa(number)
	}
	return label
}

// Lettered tells the verses that an edition prints with a letter ("17a"), whose ids
// are numbered from 101 on. Other editions can lack them.
func Lettered(id string) bool {
	book, chapter, verse, ok := ParseVerseID(id)
	return ok && verse > 100 && (book != "PSA" || chapter != 119)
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
