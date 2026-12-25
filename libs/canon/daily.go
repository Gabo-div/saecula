package canon

// dailyVerses and dailyParagraphs are the rotation for days nobody curated:
// well-known verses and Catechism paragraphs, one per day of the year. Edit
// freely — the order only decides which day each one lands on.
var dailyVerses = []string{
	"JHN.3.16", "PSA.23.1", "ROM.8.28", "PHP.4.13", "ISA.41.10", "JER.29.11",
	"MAT.6.33", "PRO.3.5", "JOS.1.9", "PSA.46.2", "2CO.5.17", "GAL.2.20",
	"EPH.2.8", "HEB.11.1", "JAS.1.2", "1PE.5.7", "1JN.4.8", "REV.21.4",
	"MAT.11.28", "LUK.1.37", "PSA.27.1", "PSA.91.1", "ROM.12.2", "1CO.13.4",
	"PHP.4.6", "COL.3.23", "PSA.119.105", "MAT.5.9", "JHN.14.6", "JHN.8.12",
	"PSA.34.9", "ISA.40.31", "MIC.6.8", "ZEP.3.17", "PSA.16.11", "ROM.5.8",
	"EPH.6.10", "2TI.1.7", "HEB.12.2", "1PE.2.9", "1JN.1.9", "REV.3.20",
	"ACT.1.8", "PSA.100.5", "PRO.16.3", "MAT.28.19",
}

var dailyParagraphs = []int{
	27, 30, 45, 50, 74, 85, 102, 121, 144, 160,
	172, 195, 210, 222, 240, 257, 262, 271, 289, 295,
	305, 321, 332, 344, 358, 362, 371, 386, 398, 421,
	431, 442, 453, 458, 464, 469, 480, 490, 496, 512,
	526, 533, 540, 552, 561, 576, 581, 599, 618, 654,
}

// Daily returns the verse id and the Catechism paragraph number for a day of
// the year (1-366).
func Daily(yearDay int) (verseID string, paragraph int) {
	i := yearDay - 1
	return dailyVerses[i%len(dailyVerses)], dailyParagraphs[i%len(dailyParagraphs)]
}
