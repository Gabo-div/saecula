import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { XStack, YStack } from '@/components/box';
import { Icon } from '@/components/Icon';
import { fetchStreakHistory } from '@/api/client';
import { Sheet } from '@/components/Sheet';
import { Phoenix } from '@/components/Phoenix';
import { PillButton, Text } from '@/components/ui';
import { WeekStrip, localISO, mondayOf } from '@/components/WeekStrip';
import { askForReviewOnce } from '@/lib/review';
import { useStreakStore } from '@/store/streakStore';
import { useAppTheme } from '@/store/themeStore';
import { EMBER } from '@/theme/colors';

// Bottom sheet celebrating the first devotional action that completes the day.
// Driven by streakStore.celebrate; dismissed by tapping the scrim or the button.
// (A RN Modal only renders reliably inside the navigator tree, so this is
// mounted from RootTabs, not as a sibling of NavigationContainer.)
export function StreakCelebration() {
  const c = useAppTheme();
  const { t } = useTranslation();
  const count = useStreakStore((s) => s.celebrate);
  const clearCelebrate = useStreakStore((s) => s.clearCelebrate);
  const clear = () => {
    clearCelebrate();
    void askForReviewOnce(count ?? 0);
  };

  const [done, setDone] = useState<Set<string>>(new Set());

  // Load this week's completed days when the sheet opens (today's row already
  // exists — the check-in that triggered this created it).
  useEffect(() => {
    if (count == null) return;
    const today = new Date();
    fetchStreakHistory(localISO(mondayOf(today)), localISO(today))
      .then((r) => setDone(new Set(r.entries.map((e) => e.day))))
      .catch(() => {});
  }, [count]);

  return (
    <Sheet visible={count != null} onClose={clear}>
      <YStack px="$4" gap={18}>
        {/* The drawing is empty above the sparks. */}
        <YStack items="center" gap={6} mt={-44}>
          <Phoenix pose="party" size={300} />
          <Text color={c.text} fontSize={28} lineHeight={34} fontWeight="800" text="center">
            {t('streak.completedTitle')}
          </Text>
          <Text color={c.muted} fontSize={16} text="center">
            {t('streak.keepGoing')}
          </Text>
        </YStack>
        <XStack items="center" justify="center" gap={8}>
          <Icon name="fire" size={34} color={EMBER} />
          <Text color={c.text} fontSize={48} lineHeight={54} fontWeight="800">
            {count ?? 0}
          </Text>
        </XStack>
        <WeekStrip done={done} />
        <PillButton label={t('streak.continue')} testID="streak-celebrate-continue" onPress={clear} />
      </YStack>
    </Sheet>
  );
}
