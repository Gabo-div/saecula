import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Spinner, View, XStack, YStack } from '@/components/box';
import { fetchCalendarYear, fetchSaintRomcalIds } from '@/api/client';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Chevron, Stepper, Text } from '@/components/ui';
import { todayAsUTC } from '@/lib/dates';
import { capitalize } from '@/lib/text';
import type { CalendarStackParamList } from '@/navigation/RootTabs';
import { useTabBarSpace } from '@/navigation/tabs';
import { useLanguageStore } from '@/store/languageStore';
import { useAppTheme } from '@/store/themeStore';
import { liturgicalColor, rankOrder } from '@/theme/liturgical';
import type { Celebration } from '@/types/api';

type Props = NativeStackScreenProps<CalendarStackParamList, 'SaintsCalendar'>;

const LOCALES: Record<string, string> = { en: 'en-US', es: 'es-ES', la: 'la' };

// All month arithmetic is in UTC to match the ISO dates the API keys on.
function startOfMonth(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}
function addMonths(d: Date, n: number): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
}
function pad(n: number): string {
  return String(n).padStart(2, '0');
}

interface DayEntry {
  iso: string;
  day: number;
  weekday: string;
  cels: Celebration[];
}

// The saints calendar (santoral): the sanctoral cycle browsed a month at a
// time. It filters the full-year payload down to days that honor a saint,
// leaving the temporal cycle (Sundays, ferias, seasons) to the celebrations
// screen.
export function SaintsScreen({ navigation }: Props) {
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
  // Calendar day ids that have a saint profile — only those rows link to detail.
  const [saintIds, setSaintIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    fetchSaintRomcalIds()
      .then((ids) => setSaintIds(new Set(ids)))
      .catch(() => setSaintIds(new Set()));
  }, []);

  const year = viewMonth.getUTCFullYear();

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
      return `${year}-${pad(viewMonth.getUTCMonth() + 1)}`;
    }
  }, [viewMonth, locale, year]);

  // Days of the viewed month that carry at least one saint, primary first.
  const entries = useMemo<DayEntry[]>(() => {
    if (!days) return [];
    const month = viewMonth.getUTCMonth();
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const out: DayEntry[] = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${pad(month + 1)}-${pad(d)}`;
      const cels = (days[iso] ?? [])
        .filter((x) => x.sanctoral)
        .sort((a, b) => rankOrder(a.rank) - rankOrder(b.rank));
      if (cels.length === 0) continue;
      let weekday = '';
      try {
        weekday = new Date(`${iso}T00:00:00Z`).toLocaleDateString(locale, {
          weekday: 'short',
          timeZone: 'UTC',
        });
      } catch {
        // leave blank
      }
      out.push({ iso, day: d, weekday, cels });
    }
    return out;
  }, [days, viewMonth, year, locale]);

  return (
    <View flex={1} bg={c.bg} pt={insets.top + 8}>
      <ScreenHeader title={t('calendar.saints')} onBack={() => navigation.goBack()} />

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

      {days && !loading && entries.length === 0 && (
        <Text color={c.muted} fontSize={16} self="center" mt="$8" px="$8" text="center">
          {t('calendar.saintsEmpty')}
        </Text>
      )}

      {days && !loading && entries.length > 0 && (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: space }}>
          {entries.map((e) => (
            <XStack key={e.iso} gap={12} py={12} borderBottomWidth={1} borderBottomColor={c.border}>
              <YStack width={42} items="center">
                <Text color={c.text} fontSize={22} lineHeight={26} fontWeight="700">
                  {e.day}
                </Text>
                <Text color={c.muted} fontSize={13}>
                  {capitalize(e.weekday)}
                </Text>
              </YStack>

              <YStack flex={1} gap={10} justify="center">
                {e.cels.map((cel, i) => {
                  const hasSaint = saintIds.has(cel.id);
                  return (
                    <XStack
                      key={`${cel.id}-${i}`}
                      gap={12}
                      items="center"
                      onPress={hasSaint ? () => navigation.navigate('SaintDetail', { key: cel.id }) : undefined}
                      pressStyle={hasSaint ? { opacity: 0.6 } : undefined}
                    >
                      <View width={10} height={10} rounded={5} bg={liturgicalColor(cel.colors[0])} />
                      <YStack flex={1} gap={2}>
                        <Text color={c.text} fontSize={16} lineHeight={21} fontWeight="600">
                          {cel.name}
                        </Text>
                        <Text color={c.muted} fontSize={14}>
                          {capitalize(cel.rank_name)}
                        </Text>
                      </YStack>
                      {hasSaint && <Chevron />}
                    </XStack>
                  );
                })}
              </YStack>
            </XStack>
          ))}
        </ScrollView>
      )}
    </View>
  );
}
