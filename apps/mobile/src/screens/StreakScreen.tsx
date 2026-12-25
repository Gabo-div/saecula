import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { View, XStack, YStack } from '@/components/box';
import { fetchStreakHistory } from '@/api/client';
import { ScreenHeader } from '@/components/ScreenHeader';
import { StreakNumbers } from '@/components/StreakSheet';
import { StreakDay } from '@/components/Phoenix';
import { Stepper, Text } from '@/components/ui';
import { formatDate, monthGrid, todayLocalISO, weekdayInitials } from '@saecula/shared/src/lib/dates';
import { useTabBarSpace } from '@/navigation/tabs';
import { useLanguageStore } from '@/store/languageStore';
import { useAppTheme } from '@/store/themeStore';

const LOCALES: Record<string, string> = { en: 'en-US', es: 'es-ES', la: 'es-ES' };

function iso(y: number, m: number, d: number): string {
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function StreakScreen({ navigation }: { navigation: { goBack: () => void } }) {
  const c = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const space = useTabBarSpace();
  const language = useLanguageStore((s) => s.language);
  const locale = LOCALES[language] ?? 'en-US';

  const [view, setView] = useState(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() };
  });
  const [done, setDone] = useState<Set<string>>(new Set());

  useEffect(() => {
    const { year, month } = view;
    const from = iso(year, month, 1);
    const to = iso(year, month, new Date(year, month + 1, 0).getDate());
    fetchStreakHistory(from, to)
      .then((r) => setDone(new Set(r.entries.map((e) => e.day))))
      .catch(() => {});
  }, [view]);

  const monthLabel = useMemo(() => {
    try {
      return formatDate(new Date(view.year, view.month, 1), locale, { month: 'long', year: 'numeric' });
    } catch {
      return `${view.year}-${view.month + 1}`;
    }
  }, [view, locale]);

  const cells = monthGrid(view.year, view.month);
  const today = todayLocalISO();

  const step = (delta: number) =>
    setView((v) => {
      const d = new Date(v.year, v.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });

  return (
    <View flex={1} bg={c.bg} pt={insets.top + 8}>
      <ScreenHeader title={t('streak.title')} onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: space, gap: 22 }}>
        <StreakNumbers />

        <Stepper
          label={monthLabel}
          onPrev={() => step(-1)}
          onNext={() => step(1)}
          testID={{ prev: 'streak-prev-month', next: 'streak-next-month' }}
        />

        <YStack gap={7}>
          <XStack>
            {weekdayInitials(locale).map((w, i) => (
              <Text key={i} flex={1} text="center" color={c.muted} fontSize={13} fontWeight="600">
                {w}
              </Text>
            ))}
          </XStack>
          {Array.from({ length: 6 }, (_, row) => (
            <XStack key={row}>
              {cells.slice(row * 7, row * 7 + 7).map((day, col) => {
                if (day == null) return <View key={col} flex={1} height={46} />;
                const cell = iso(view.year, view.month, day);
                return (
                  <View key={col} flex={1} items="center">
                    <StreakDay day={day} done={done.has(cell)} today={cell === today} size={46} />
                  </View>
                );
              })}
            </XStack>
          ))}
        </YStack>
      </ScrollView>
    </View>
  );
}
