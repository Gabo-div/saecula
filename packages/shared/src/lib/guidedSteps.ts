import { PRAYERS, type PrayerLang } from '@saecula/contracts/src/prayers';

import type { GuidedPrayer, GuidedSection, GuidedStep, MysterySet } from '../data/guided';

export function pick(rec: Record<PrayerLang, string>, lang: PrayerLang): string {
  return rec[lang] ?? rec.la ?? rec.en;
}

// Short chip labels — the set adjective alone, not the full "Los Misterios …".
const SHORT_SET: Record<string, Record<PrayerLang, string>> = {
  joyful: { en: 'Joyful', es: 'Gozosos', la: 'Gaudiosa' },
  luminous: { en: 'Luminous', es: 'Luminosos', la: 'Luminosa' },
  sorrowful: { en: 'Sorrowful', es: 'Dolorosos', la: 'Dolorosa' },
  glorious: { en: 'Glorious', es: 'Gloriosos', la: 'Gloriosa' },
};

export function shortName(set: MysterySet, lang: PrayerLang): string {
  return SHORT_SET[set.id] ? pick(SHORT_SET[set.id], lang) : pick(set.name, lang);
}

export interface FlatStep {
  section: string; // contextual line above the step
  label: string;
  text: string; // prayer text, or '' for an announcement
  beads: number; // how many times it is prayed (1, 3, 10)
}

function stepText(step: GuidedStep, lang: PrayerLang): string {
  if (step.prayerId) {
    const p = PRAYERS.find((x) => x.id === step.prayerId);
    if (p) return p.text[lang] ?? p.text.la ?? p.text.en;
  }
  return step.body ? pick(step.body, lang) : '';
}

// Rosary order: opening, then the five decades (each announced), then closing.
function buildRosary(
  rosary: NonNullable<GuidedPrayer['rosary']>,
  set: MysterySet,
  l: PrayerLang,
  orderLabel: string,
): FlatStep[] {
  const out: FlatStep[] = [];
  for (const s of rosary.opening) {
    out.push({ section: orderLabel, label: pick(s.label, l), text: stepText(s, l), beads: s.repeat ?? 1 });
  }
  set.mysteries.forEach((m, i) => {
    out.push({ section: pick(set.name, l), label: `${i + 1}. ${pick(m.title, l)}`, text: '', beads: 1 });
    for (const s of rosary.decade) {
      out.push({ section: pick(m.title, l), label: pick(s.label, l), text: stepText(s, l), beads: s.repeat ?? 1 });
    }
  });
  for (const s of rosary.closing) {
    out.push({ section: pick(set.name, l), label: pick(s.label, l), text: stepText(s, l), beads: s.repeat ?? 1 });
  }
  return out;
}

// A plain sectioned prayer (Angelus, Stations, Divine Mercy): each section is
// announced by its title, then its steps follow.
function buildSections(sections: GuidedSection[], l: PrayerLang): FlatStep[] {
  const out: FlatStep[] = [];
  for (const sec of sections) {
    const title = pick(sec.title, l);
    out.push({ section: title, label: title, text: '', beads: 1 });
    for (const s of sec.steps) {
      out.push({ section: title, label: pick(s.label, l), text: stepText(s, l), beads: s.repeat ?? 1 });
    }
  }
  return out;
}

// guidedSteps is the whole prayer as one list, to go through it step by step.
export function guidedSteps(prayer: GuidedPrayer, set: MysterySet, l: PrayerLang, orderLabel: string): FlatStep[] {
  if (prayer.rosary) return buildRosary(prayer.rosary, set, l, orderLabel);
  return buildSections(prayer.sections ?? [], l);
}
