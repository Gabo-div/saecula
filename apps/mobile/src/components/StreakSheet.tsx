import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View, XStack, YStack } from 'tamagui';

import { fetchStreakHistory } from '@/api/client';
import { Sheet } from '@/components/Sheet';
import { Phoenix } from '@/components/Phoenix';
import { PillButton, Text } from '@/components/ui';
import { WeekStrip, localISO, mondayOf } from '@/components/WeekStrip';
import { useStreakStore } from '@/store/streakStore';
import { useAppTheme } from '@/store/themeStore';
import { EMBER } from '@/theme/colors';

// weeksInARow counts consecutive Mon–Sun weeks (ending this week) that hold at
// least one active day. The current week counts once it has any activity.
function weeksInARow(done: Set<string>, today: Date): number {
  let weeks = 0;
  const cursor = mondayOf(today);
  for (;;) {
    let any = false;
    for (let i = 0; i < 7; i++) {
      const day = new Date(cursor);
      day.setDate(cursor.getDate() + i);
      if (done.has(localISO(day))) {
        any = true;
        break;
      }
    }
    if (!any) break;
    weeks += 1;
    cursor.setDate(cursor.getDate() - 7);
  }
  return weeks;
}

// Current and best streak side by side.
export function StreakNumbers() {
  const c = useAppTheme();
  const { t } = useTranslation();
  const current = useStreakStore((s) => s.current);
  const best = useStreakStore((s) => s.best);
  return (
    <XStack gap="$7">
      {[
        { value: current, label: t('streak.current'), color: EMBER },
        { value: best, label: t('streak.best'), color: c.muted },
      ].map((s) => (
        <YStack key={s.label} gap={2}>
          <XStack items="center" gap={8}>
            <MaterialCommunityIcons name="fire" size={30} color={s.color} />
            <Text color={c.text} fontSize={44} lineHeight={50} fontWeight="800">
              {s.value}
            </Text>
          </XStack>
          <Text color={c.muted} fontSize={14}>
            {s.label}
          </Text>
        </YStack>
      ))}
    </XStack>
  );
}

export function StreakSheet({
  visible,
  onClose,
  onOpenHistory,
}: {
  visible: boolean;
  onClose: () => void;
  onOpenHistory: () => void;
}) {
  const c = useAppTheme();
  const { t } = useTranslation();
  const [done, setDone] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!visible) return;
    const today = new Date();
    const from = `${today.getFullYear()}-01-01`;
    fetchStreakHistory(from, localISO(today))
      .then((r) => setDone(new Set(r.entries.map((e) => e.day))))
      .catch(() => {});
  }, [visible]);

  const weeks = weeksInARow(done, new Date());

  return (
    <Sheet visible={visible} onClose={onClose}>
      <YStack px="$4" pt="$2" gap={20}>
        <XStack>
          <YStack flex={1} gap={18}>
            <Text color={c.text} fontSize={22} lineHeight={28} fontWeight="700">
              {t('streak.tagline')}
            </Text>
            <StreakNumbers />
          </YStack>
          <View mt={-4} mr={-6}>
            <Phoenix pose="hello" size={128} />
          </View>
        </XStack>
        <WeekStrip done={done} />
        <Text color={c.muted} fontSize={14} text="center">
          {t('streak.daysThisYear', { count: done.size })}
          {weeks > 0 ? `, ${t('streak.weeks', { count: weeks })}` : ''}
        </Text>
        <PillButton label={t('streak.history')} testID="streak-history" onPress={onOpenHistory} />
      </YStack>
    </Sheet>
  );
}
