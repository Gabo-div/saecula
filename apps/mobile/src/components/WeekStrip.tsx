
import { XStack, YStack } from '@/components/box';
import { StreakDay } from '@/components/Phoenix';
import { Text } from '@/components/ui';
import { weekdayInitials } from '@saecula/shared/src/lib/dates';
import { useLanguageStore } from '@/store/languageStore';
import { useAppTheme } from '@/store/themeStore';

const LOCALES: Record<string, string> = { en: 'en-US', es: 'es-ES', la: 'es-ES' };

export function localISO(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

// Monday of the given local date's week (weeks start Monday, matching the app's
// liturgical week and the reference layout).
export function mondayOf(d: Date): Date {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const offset = (copy.getDay() + 6) % 7; // 0 = Monday
  copy.setDate(copy.getDate() - offset);
  return copy;
}

// The current week, Monday → Sunday.
export function WeekStrip({ done }: { done: Set<string> }) {
  const c = useAppTheme();
  const language = useLanguageStore((s) => s.language);
  const today = localISO(new Date());
  const monday = mondayOf(new Date());

  return (
    <XStack justify="space-between" width="100%">
      {weekdayInitials(LOCALES[language] ?? 'en-US').map((label, i) => {
        const d = new Date(monday);
        d.setDate(monday.getDate() + i);
        const iso = localISO(d);
        return (
          <YStack key={iso} items="center" gap="$2" flex={1}>
            <Text color={c.muted} fontSize={13} fontWeight="600">
              {label}
            </Text>
            <StreakDay day={d.getDate()} done={done.has(iso)} today={iso === today} size={42} />
          </YStack>
        );
      })}
    </XStack>
  );
}
