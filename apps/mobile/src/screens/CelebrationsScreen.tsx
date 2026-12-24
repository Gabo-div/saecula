import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Spinner, View, XStack, YStack } from '@/components/box';
import { fetchCalendarYear } from '@/api/client';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Sheet } from '@/components/Sheet';
import { Card, PillButton, SectionLabel, Stepper, Text } from '@/components/ui';
import { todayAsUTC } from '@/lib/dates';
import { capitalize } from '@/lib/text';
import type { CalendarStackParamList } from '@/navigation/RootTabs';
import { useTabBarSpace } from '@/navigation/tabs';
import { useLanguageStore } from '@/store/languageStore';
import { useAppTheme } from '@/store/themeStore';
import type { ThemeColor } from '@/theme/colors';
import { liturgicalColor, rankOrder } from '@/theme/liturgical';
import type { Celebration } from '@/types/api';

type Props = NativeStackScreenProps<CalendarStackParamList, 'Celebrations'>;

const LOCALES: Record<string, string> = { en: 'en-US', es: 'es-ES', la: 'la' };

// Month arithmetic in UTC to match the ISO dates the API keys on.
function startOfMonth(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}
function addMonths(d: Date, n: number): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
}
function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function shortDate(iso: string, locale: string): string {
  try {
    return new Date(`${iso}T00:00:00Z`).toLocaleDateString(locale, {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    });
  } catch {
    return iso;
  }
}

function longDate(iso: string, locale: string): string {
  try {
    return new Date(`${iso}T00:00:00Z`).toLocaleDateString(locale, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
  } catch {
    return iso;
  }
}

interface SeasonRun {
  season: string;
  name: string;
  color: ThemeColor;
  start: string;
  end: string;
}

interface FeastEntry {
  iso: string;
  cel: Celebration;
}

// The celebrations screen presents the temporal cycle a month at a time: the
// liturgical seasons touching the month, then its solemnities and feasts in
// date order. The santoral (saints) lives on its own screen.
export function CelebrationsScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const space = useTabBarSpace();
  const c = useAppTheme();
  const { t } = useTranslation();
  const language = useLanguageStore((s) => s.language);
  const locale = LOCALES[language] ?? 'en-US';

  const [viewMonth, setViewMonth] = useState(() => startOfMonth(todayAsUTC()));
  const [days, setDays] = useState<Record<string, Celebration[]> | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<FeastEntry | null>(null);

  const year = viewMonth.getUTCFullYear();
  const month = viewMonth.getUTCMonth();
  const monthPrefix = `${year}-${pad(month + 1)}-`;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchCalendarYear(year);
      setDays(res.days);
    } catch {
      setDays(null);
      setError(t('calendar.calendarLoadError'));
    } finally {
      setLoading(false);
    }
  }, [year, language, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const monthLabel = useMemo(() => {
    try {
      return viewMonth.toLocaleDateString(locale, {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      });
    } catch {
      return `${year}-${pad(month + 1)}`;
    }
  }, [viewMonth, locale, year, month]);

  const sortedDates = useMemo(() => (days ? Object.keys(days).sort() : []), [days]);

  // Contiguous same-season spans across the whole year, then kept only if they
  // overlap the viewed month. Full ranges are shown (not clipped) so a season
  // straddling the month still reads with its true start and end.
  const seasons = useMemo<SeasonRun[]>(() => {
    if (!days) return [];
    const runs: SeasonRun[] = [];
    for (const iso of sortedDates) {
      const primary = days[iso][0];
      if (!primary?.season) continue;
      const last = runs[runs.length - 1];
      if (last && last.season === primary.season) {
        last.end = iso;
      } else {
        runs.push({
          season: primary.season,
          name: primary.season_name,
          color: liturgicalColor(primary.colors[0]),
          start: iso,
          end: iso,
        });
      }
    }
    const monthStart = `${monthPrefix}01`;
    const monthEnd = `${monthPrefix}31`;
    return runs.filter((r) => r.start <= monthEnd && r.end >= monthStart);
  }, [days, sortedDates, monthPrefix]);

  // Solemnities and feasts within the viewed month, in date order.
  const feasts = useMemo<FeastEntry[]>(() => {
    if (!days) return [];
    const out: FeastEntry[] = [];
    for (const iso of sortedDates) {
      if (!iso.startsWith(monthPrefix)) continue;
      const top = [...days[iso]]
        .filter((x) => x.rank === 'SOLEMNITY' || x.rank === 'FEAST')
        .sort((a, b) => rankOrder(a.rank) - rankOrder(b.rank))[0];
      if (top) out.push({ iso, cel: top });
    }
    return out;
  }, [days, sortedDates, monthPrefix]);

  return (
    <View flex={1} bg={c.bg} pt={insets.top + 8}>
      <ScreenHeader title={t('calendar.celebrations')} onBack={() => navigation.goBack()} />

      <View px="$4" py={6}>
        <Stepper
          label={monthLabel}
          onPrev={() => setViewMonth((m) => addMonths(m, -1))}
          onNext={() => setViewMonth((m) => addMonths(m, 1))}
        />
      </View>

      {loading && <Spinner mt="$4" size="large" color={c.accent} />}
      {error && !loading && (
        <Text color={c.muted} fontSize={16} self="center" mt="$8" px="$8" text="center">
          {error}
        </Text>
      )}

      {days && !loading && (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 24, paddingBottom: space }}>
          {seasons.length > 0 && (
            <YStack gap={10}>
              <SectionLabel>{t('calendar.seasons')}</SectionLabel>
              <XStack flexWrap="wrap" gap={10}>
                {seasons.map((s, i) => (
                  <Card key={`${s.season}-${i}`} flex={1} minW={150} p={16} gap={4}>
                    <XStack items="center" gap={8}>
                      <View width={10} height={10} rounded={5} bg={s.color} />
                      <Text flex={1} color={c.text} fontSize={17} fontWeight="700">
                        {s.name}
                      </Text>
                    </XStack>
                    <Text color={c.muted} fontSize={14}>
                      {shortDate(s.start, locale)} – {shortDate(s.end, locale)}
                    </Text>
                  </Card>
                ))}
              </XStack>
            </YStack>
          )}

          <YStack>
            <SectionLabel>{t('calendar.solemnitiesAndFeasts')}</SectionLabel>
            {feasts.length === 0 && (
              <Text color={c.muted} fontSize={15} mt={10}>
                {t('calendar.celebrationsEmpty')}
              </Text>
            )}
            {feasts.map((f, i) => (
              <XStack
                key={`${f.iso}-${i}`}
                role="button"
                gap={12}
                py={12}
                items="center"
                borderBottomWidth={1}
                borderBottomColor={c.border}
                onPress={() => setSelected(f)}
                pressStyle={{ opacity: 0.6 }}
              >
                <Text color={c.text} fontSize={22} lineHeight={26} fontWeight="700" width={42} text="center">
                  {Number(f.iso.slice(8))}
                </Text>
                <View width={10} height={10} rounded={5} bg={liturgicalColor(f.cel.colors[0])} />
                <YStack flex={1} gap={2}>
                  <Text color={c.text} fontSize={16} lineHeight={21} fontWeight="600">
                    {f.cel.name}
                  </Text>
                  <XStack gap={10} flexWrap="wrap">
                    <Text color={c.muted} fontSize={14}>
                      {capitalize(f.cel.rank_name)}
                    </Text>
                    {f.cel.holy_day && (
                      <Text color={c.accent} fontSize={14} fontWeight="700">
                        {t('calendar.holyDay')}
                      </Text>
                    )}
                  </XStack>
                </YStack>
              </XStack>
            ))}
          </YStack>
        </ScrollView>
      )}

      <Sheet
        visible={selected !== null}
        onClose={() => setSelected(null)}
        title={selected ? capitalize(longDate(selected.iso, locale)) : undefined}
      >
        {selected && (
          <YStack px="$4" gap={14}>
            <XStack gap={12} items="flex-start">
              <View width={12} height={12} rounded={6} mt={10} bg={liturgicalColor(selected.cel.colors[0])} />
              <Text color={c.text} fontSize={24} lineHeight={30} fontWeight="800" flex={1}>
                {selected.cel.name}
              </Text>
            </XStack>
            <XStack gap={10} flexWrap="wrap">
              <Text color={c.muted} fontSize={15}>
                {[
                  capitalize(selected.cel.rank_name),
                  selected.cel.season_name,
                  selected.cel.optional && t('calendar.optional'),
                ]
                  .filter(Boolean)
                  .join(', ')}
              </Text>
              {selected.cel.holy_day && (
                <Text color={c.accent} fontSize={15} fontWeight="700">
                  {t('calendar.holyDay')}
                </Text>
              )}
            </XStack>
            <PillButton
              icon="book-open-outline"
              label={t('calendar.readings')}
              onPress={() => {
                const iso = selected.iso;
                setSelected(null);
                navigation.navigate('DailyReadings', { date: iso });
              }}
            />
          </YStack>
        )}
      </Sheet>
    </View>
  );
}
