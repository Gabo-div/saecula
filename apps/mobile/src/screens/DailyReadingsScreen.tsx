import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Spinner, View, YStack } from '@/components/box';
import { fetchDailyReadings } from '@/api/client';
import { DatePickerSheet } from '@/components/DatePickerSheet';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Stepper, Text } from '@/components/ui';
import { formatDate, todayLocalISO } from '@saecula/shared/src/lib/dates';
import { follows } from '@saecula/shared/src/lib/verseRange';
import { verseLines } from '@saecula/shared/src/lib/verseText';
import type { CalendarStackParamList } from '@/navigation/RootTabs';
import { useTabBarSpace } from '@/navigation/tabs';
import { useLanguageStore } from '@/store/languageStore';
import { useStreakStore } from '@/store/streakStore';
import { useAppTheme } from '@/store/themeStore';
import { serif } from '@/theme/colors';
import type { DailyReadingsResponse } from '@/types/api';

type Props = NativeStackScreenProps<CalendarStackParamList, 'DailyReadings'>;

const LOCALES: Record<string, string> = { en: 'en-US', es: 'es-ES', la: 'la' };

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function shiftDate(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return isoDate(d);
}

export function DailyReadingsScreen({ navigation, route }: Props) {
  const insets = useSafeAreaInsets();
  const space = useTabBarSpace();
  const c = useAppTheme();
  const { t } = useTranslation();
  const language = useLanguageStore((s) => s.language);

  const [date, setDate] = useState(() => route.params?.date ?? todayLocalISO());
  const [data, setData] = useState<DailyReadingsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    // Stepping quickly leaves several requests in flight; only the one for the
    // date on screen counts.
    let current = true;
    setLoading(true);
    setError(null);
    fetchDailyReadings(date)
      .then((res) => {
        if (!current) return;
        setData(res);
        useStreakStore.getState().checkin('readings');
      })
      .catch(() => {
        if (!current) return;
        setData(null);
        setError(t('calendar.noReadings'));
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [date, language, t]);

  const locale = LOCALES[language] ?? 'en-US';
  let dateLabel = date;
  try {
    dateLabel = formatDate(new Date(`${date}T00:00:00Z`), locale, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      timeZone: 'UTC',
    });
  } catch {
    // keep ISO fallback
  }

  const readingLabel = (type: string) =>
    t(`calendar.readingTypes.${type}`, {
      defaultValue: type.replace(/_/g, ' '),
    });

  return (
    <View flex={1} bg={c.bg} pt={insets.top + 8}>
      <ScreenHeader title={t('calendar.readings')} onBack={() => navigation.goBack()} />

      <View px="$4" py={6}>
        <Stepper
          label={dateLabel}
          onPrev={() => setDate((d) => shiftDate(d, -1))}
          onNext={() => setDate((d) => shiftDate(d, 1))}
          onLabel={() => setPickerOpen(true)}
          testID={{ prev: 'readings-prev-day', next: 'readings-next-day', label: 'readings-date' }}
        />
      </View>

      {loading && <Spinner mt="$4" size="large" color={c.accent} />}
      {error && !loading && (
        <Text color={c.muted} fontSize={16} self="center" mt="$8" px="$8" text="center">
          {error}
        </Text>
      )}

      {data && !loading && (
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: space, gap: 24 }}>
          {data.readings.map((reading, i) => (
            <YStack key={`${reading.type}-${i}`} gap={10}>
              {i > 0 && <View borderBottomWidth={1} borderColor={c.border} mb={14} />}
              <YStack gap={3}>
                <Text color={c.accent} fontSize={14} fontWeight="600">
                  {reading.alternative
                    ? `${t('calendar.alternative')}: ${readingLabel(reading.type)}`
                    : readingLabel(reading.type)}
                </Text>
                <Text color={c.text} fontSize={21} lineHeight={27} fontWeight="700">
                  {reading.reference}
                </Text>
              </YStack>
              {reading.verses.map((v, n) => {
                const before = reading.verses[n - 1];
                const skipped =
                  before?.chapter === v.chapter &&
                  !follows(before.label ?? `${before.number}`, v.label ?? `${v.number}`);
                return (
                  <YStack key={v.entity_id} gap={10}>
                    {skipped && (
                      <Text color={c.muted} fontSize={16}>
                        (…)
                      </Text>
                    )}
                    <Text color={c.text} fontFamily={serif} fontSize={18} lineHeight={28}>
                      {v.text ? verseLines(v.text) : '—'}
                    </Text>
                  </YStack>
                );
              })}
            </YStack>
          ))}
        </ScrollView>
      )}

      <DatePickerSheet
        visible={pickerOpen}
        value={date}
        onSelect={setDate}
        onClose={() => setPickerOpen(false)}
      />
    </View>
  );
}
