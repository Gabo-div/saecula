// gen.mjs — precomputes the General Roman liturgical calendar into compact
// JSON that the Go backend embeds (see ../calendar.go). romcal output for a
// given gregorian year is deterministic, so this runs at build time only —
// never at serve time, keeping a JS runtime out of the Go service.
//
// Usage: npm install && npm run gen   (writes ../data/calendar.<lang>.json)
//
// Range is intentionally a handful of years around the present; fixed saints
// repeat every year but movable feasts and seasons shift, so each year is
// computed in full. Widen YEAR_START/YEAR_END and re-run to cover more.

import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { Romcal } from 'romcal';
import {
  GeneralRoman_En,
  GeneralRoman_Es,
  GeneralRoman_La,
} from '@romcal/calendar.general-roman';

const YEAR_START = 2024;
const YEAR_END = 2030;

// UI language → romcal localized calendar. The app speaks en/es/la.
const LOCALES = {
  en: GeneralRoman_En,
  es: GeneralRoman_Es,
  la: GeneralRoman_La,
};

// romcal's Spanish names this rank in the plural.
const RANK_NAMES = { solemnidades: 'solemnidad' };

// Names romcal gets wrong, by day id.
const NAMES = {
  es: {
    joseph_spouse_of_mary: 'San José, esposo de la Virgen María',
    thursday_of_the_lords_supper: 'Jueves Santo',
    nativity_of_john_the_baptist: 'Nacimiento de San Juan Bautista',
    thomas_aquinas_priest: 'Santo Tomás de Aquino, presbítero y doctor de la Iglesia',
    cyril_of_jerusalem_bishop: 'San Cirilo de Jerusalén, obispo y doctor de la Iglesia',
    cyril_of_alexandria_bishop: 'San Cirilo de Alejandría, obispo y doctor de la Iglesia',
    catherine_of_alexandria_virgin: 'Santa Catalina de Alejandría, virgen y mártir',
    robert_bellarmine_bishop: 'San Roberto Belarmino, obispo y doctor de la Iglesia',
    blaise_of_sebaste_bishop: 'San Blas, obispo y mártir',
    john_xxiii_pope: 'San Juan XXIII, papa',
    john_paul_ii_pope: 'San Juan Pablo II, papa',
    john_of_kanty_priest: 'San Juan de Kety, presbítero',
    thomas_becket_bishop: 'Santo Tomás Becket, obispo y mártir',
    pontian_i_pope_and_hippolytus_of_rome_priest:
      'Santos Ponciano, papa, e Hipólito, presbítero, mártires',
    cornelius_i_pope_and_cyprian_of_carthage_bishop_martyrs:
      'Santos Cornelio, papa, y Cipriano, obispo, mártires',
    our_lady_of_sorrows: 'Bienaventurada Virgen María de los Dolores',
    christopher_magallanes_priest_and_companions_martyrs:
      'San Cristóbal Magallanes, presbítero, y compañeros, mártires',
    lawrence_ruiz_and_companions_martyrs: 'San Lorenzo Ruiz y compañeros, mártires',
    anthony_of_egypt_abbot: 'San Antonio de Egipto, abad',
    gregory_of_narek_abbot: 'San Gregorio de Narek, abad y doctor de la Iglesia',
    romuald_of_ravenna_abbot: 'San Romualdo, abad',
    columban_of_luxeuil_abbot: 'San Columbano, abad',
    ephrem_the_syrian_deacon: 'San Efrén de Siria, diácono y doctor de la Iglesia',
    stephen_the_first_martyr: 'San Esteban, primer mártir',
  },
  la: { thursday_of_the_lords_supper: 'Feria V in Cena Domini' },
};

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, '..', 'data');

// compact maps a romcal LiturgicalDay to the minimal record the backend
// serves. `sanctoral` is the saints/proper-calendar cycle (the santoral);
// ProperOfTime is the temporal cycle (Sundays, seasons, feasts of the Lord).
function compact(day, lang) {
  // snake_case keys so the Go backend parses the embedded file and serves it
  // through the same struct with no field remapping.
  const rec = {
    id: day.id,
    name: NAMES[lang]?.[day.id] ?? day.name,
    rank: day.rank,
    rank_name: RANK_NAMES[day.rankName] ?? day.rankName,
    colors: day.colors,
    season: day.seasons[0] ?? '',
    season_name: day.seasonNames[0] ?? '',
    holy_day: day.isHolyDayOfObligation,
    optional: day.isOptional,
    sanctoral: day.fromCalendarId !== 'ProperOfTime',
  };
  if (day.titles?.length) rec.titles = day.titles;
  return rec;
}

for (const [lang, localizedCalendar] of Object.entries(LOCALES)) {
  const romcal = new Romcal({ localizedCalendar, scope: 'gregorian' });
  const out = {};
  for (let year = YEAR_START; year <= YEAR_END; year++) {
    const cal = await romcal.generateCalendar(year);
    for (const [date, days] of Object.entries(cal)) {
      out[date] = days.map((day) => compact(day, lang));
    }
  }
  const path = join(outDir, `calendar.${lang}.json`);
  writeFileSync(path, JSON.stringify(out));
  const dates = Object.keys(out).length;
  console.log(`${lang}: ${dates} dates → ${path}`);
}
