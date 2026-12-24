import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { View, XStack, YStack } from 'tamagui';

import { ScreenHeader } from '@/components/ScreenHeader';
import { Phoenix } from '@/components/Phoenix';
import { Card, Chip, PillButton, SectionLabel, Segmented, Text } from '@/components/ui';
import {
  GUIDED,
  MYSTERY_SETS,
  mysterySetFor,
  type GuidedPrayer,
  type GuidedSection,
  type GuidedStep,
  type MysterySet,
} from '@/data/guided';
import { PRAYERS, type PrayerLang } from '@saecula/contracts/src/prayers';
import type { PrayersStackParamList } from '@/navigation/RootTabs';
import { useLanguageStore } from '@/store/languageStore';
import { useStreakStore } from '@/store/streakStore';
import { useAppTheme } from '@/store/themeStore';
import { serif } from '@/theme/colors';

type Props = NativeStackScreenProps<PrayersStackParamList, 'GuidedPrayer'>;

const LANGS: PrayerLang[] = ['en', 'es', 'la'];
const LANG_LABELS: Record<PrayerLang, string> = { en: 'English', es: 'Español', la: 'Latina' };

function pick(rec: Record<PrayerLang, string>, lang: PrayerLang): string {
  return rec[lang] ?? rec.la ?? rec.en;
}

// Short chip labels — the set adjective alone, not the full "Los Misterios …".
const SHORT_SET: Record<string, Record<PrayerLang, string>> = {
  joyful: { en: 'Joyful', es: 'Gozosos', la: 'Gaudiosa' },
  luminous: { en: 'Luminous', es: 'Luminosos', la: 'Luminosa' },
  sorrowful: { en: 'Sorrowful', es: 'Dolorosos', la: 'Dolorosa' },
  glorious: { en: 'Glorious', es: 'Gloriosos', la: 'Gloriosa' },
};

function shortName(set: MysterySet, lang: PrayerLang): string {
  return SHORT_SET[set.id] ? pick(SHORT_SET[set.id], lang) : pick(set.name, lang);
}

interface FlatStep {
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

export function GuidedPrayerScreen({ navigation, route }: Props) {
  const insets = useSafeAreaInsets();
  const c = useAppTheme();
  const { t } = useTranslation();
  const appLang = useLanguageStore((s) => s.language);
  const headerLang: PrayerLang = LANGS.includes(appLang as PrayerLang)
    ? (appLang as PrayerLang)
    : 'en';

  const prayer = GUIDED.find((g) => g.id === route.params.guidedId) ?? GUIDED[0];
  const isRosary = !!prayer.rosary;
  const [lang, setLang] = useState<PrayerLang>(headerLang);

  const todaySet = useMemo(() => mysterySetFor(new Date()), []);
  // 'today' tracks the weekday set; any other value pins an explicit set.
  const [selection, setSelection] = useState<'today' | MysterySet['id']>('today');
  const set =
    selection === 'today' ? todaySet : MYSTERY_SETS.find((s) => s.id === selection) ?? todaySet;
  const isToday = selection === 'today' || set.id === todaySet.id;

  const [started, setStarted] = useState(false);
  const [pos, setPos] = useState(0);
  const [bead, setBead] = useState(1);

  const seq = useMemo(() => {
    if (prayer.rosary) return buildRosary(prayer.rosary, set, lang, t('prayers.order'));
    if (prayer.sections) return buildSections(prayer.sections, lang);
    return [];
  }, [prayer, set, lang, t]);

  const begin = () => {
    setPos(0);
    setBead(1);
    setStarted(true);
  };

  const advance = () => {
    const step = seq[pos];
    if (step && step.beads > 1 && bead < step.beads) setBead(bead + 1);
    else {
      const next = pos + 1;
      setPos(next);
      setBead(1);
      if (next >= seq.length) useStreakStore.getState().checkin('prayer');
    }
  };

  const back = () => {
    if (bead > 1) setBead(bead - 1);
    else if (pos > 0) {
      setPos(pos - 1);
      setBead(1);
    }
  };

  const title = prayer.title[headerLang];

  // -- Overview: language (+ mysteries for the Rosary), then begin. ----------
  if (!started) {
    return (
      <View flex={1} bg={c.bg} pt={insets.top + 8}>
        <ScreenHeader title={title} onBack={() => navigation.goBack()} />
        <ScrollView contentContainerStyle={{ paddingVertical: 8, gap: 20, paddingBottom: insets.bottom + 24 }}>
          <View px="$4">
            <Segmented
              options={LANGS.map((l) => ({ value: l, label: LANG_LABELS[l] }))}
              value={lang}
              onChange={setLang}
            />
          </View>

          <Text px={20} color={c.text} fontFamily={serif} fontSize={18} lineHeight={27}>
            {pick(prayer.intro, lang)}
          </Text>

          {isRosary && (
            <>
              <YStack gap={10}>
                <View px="$4">
                  <SectionLabel>{t('prayers.mysteries')}</SectionLabel>
                </View>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
                >
                  <Chip label={t('calendar.today')} selected={isToday} onPress={() => setSelection('today')} />
                  {MYSTERY_SETS.map((s) => (
                    <Chip
                      key={s.id}
                      label={shortName(s, lang)}
                      selected={selection === s.id}
                      onPress={() => setSelection(s.id)}
                    />
                  ))}
                </ScrollView>
              </YStack>

              <Card mx="$4" p={18} gap={10}>
                <Text color={c.text} fontSize={18} fontWeight="700">
                  {pick(set.name, lang)}
                </Text>
                {set.mysteries.map((m, i) => (
                  <XStack key={i} gap={12}>
                    <Text color={c.accent} fontSize={16} fontWeight="700" width={14}>
                      {i + 1}
                    </Text>
                    <Text color={c.text} fontSize={16} flex={1}>
                      {pick(m.title, lang)}
                    </Text>
                  </XStack>
                ))}
              </Card>
            </>
          )}

          <View px="$4">
            <PillButton icon="play-outline" label={t('prayers.begin')} onPress={begin} />
          </View>
        </ScrollView>
      </View>
    );
  }

  // -- Finished -------------------------------------------------------------
  if (pos >= seq.length) {
    return (
      <View flex={1} bg={c.bg} pt={insets.top + 8} pb={insets.bottom + 16} px={24}>
        <YStack flex={1} items="center" justify="center" gap={8}>
          <Phoenix pose="pray" size={220} />
          <Text color={c.text} fontSize={30} lineHeight={36} fontWeight="800" text="center" mt={12}>
            {t('prayers.finished')}
          </Text>
          <Text color={c.muted} fontSize={16} text="center">
            {isRosary ? `${title}, ${pick(set.name, lang)}` : title}
          </Text>
        </YStack>
        <YStack gap={10}>
          <PillButton label={t('prayers.done')} onPress={() => navigation.goBack()} />
          <PillButton soft label={t('prayers.again')} onPress={begin} />
        </YStack>
      </View>
    );
  }

  // -- Player: one step at a time. ------------------------------------------
  const step = seq[pos];
  const counting = step.beads > 1;

  return (
    <View flex={1} bg={c.bg} pt={insets.top + 8}>
      <ScreenHeader title={title} onBack={() => navigation.goBack()} />

      {/* A repeated prayer counts its beads; any other step shows how far along
          the whole prayer is. */}
      <YStack px="$4" pt={8} pb={12} gap={10}>
        {counting ? (
          <XStack gap={4}>
            {Array.from({ length: step.beads }, (_, i) => (
              <View key={i} flex={1} height={6} rounded={3} bg={i < bead ? c.fill : c.raised} />
            ))}
          </XStack>
        ) : (
          <View height={6} rounded={3} bg={c.raised} overflow="hidden">
            <View height={6} rounded={3} bg={c.fill} width={`${Math.round(((pos + 1) / seq.length) * 100)}%`} />
          </View>
        )}
        <XStack gap={12}>
          <Text flex={1} color={c.muted} fontSize={14} fontWeight="600" numberOfLines={1}>
            {step.section}
          </Text>
          <Text color={c.muted} fontSize={14} fontWeight="600">
            {counting ? `${bead} / ${step.beads}` : `${pos + 1} / ${seq.length}`}
          </Text>
        </XStack>
      </YStack>

      {/* Step body — scrollable for long prayers; advance with the button below. */}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 20, flexGrow: 1, justifyContent: 'center', gap: 14 }}
      >
        <Text color={c.text} fontSize={28} lineHeight={34} fontWeight="800" letterSpacing={-0.4}>
          {step.label}
        </Text>
        {step.text ? (
          <Text color={c.text} fontFamily={serif} fontSize={22} lineHeight={34}>
            {step.text}
          </Text>
        ) : null}
      </ScrollView>

      <XStack items="center" gap={10} px="$4" pt={12} pb={insets.bottom + 16}>
        <View
          testID="prayer-previous"
          role="button"
          width={60}
          height={60}
          rounded={30}
          bg={c.bgElevated}
          items="center"
          justify="center"
          opacity={pos === 0 && bead === 1 ? 0.4 : 1}
          onPress={back}
          pressStyle={{ opacity: 0.7 }}
        >
          <MaterialCommunityIcons name="chevron-left" size={28} color={c.text} />
        </View>
        <View
          testID="prayer-next"
          role="button"
          flex={1}
          height={60}
          rounded={30}
          bg={c.fill}
          items="center"
          justify="center"
          onPress={advance}
          pressStyle={{ opacity: 0.85 }}
        >
          <MaterialCommunityIcons name="chevron-right" size={32} color={c.onFill} />
        </View>
      </XStack>
    </View>
  );
}
