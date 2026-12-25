import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { View, XStack, YStack } from '@/components/box';
import { Sheet } from '@/components/Sheet';
import { PillButton, Stepper, Text } from '@/components/ui';
import { formatDate, monthGrid, todayLocalISO, weekdayInitials } from '@saecula/shared/src/lib/dates';
import { useLanguageStore } from '@/store/languageStore';
import { useAppTheme } from '@/store/themeStore';

const LOCALES: Record<string, string> = { en: 'en-US', es: 'es-ES', la: 'la' };

// All arithmetic is in UTC so a day never shifts across a timezone boundary,
// matching the ISO dates the readings screen uses.
function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}
function parseISO(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`);
}
function startOfMonth(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}
function addMonths(d: Date, n: number): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
}

export function DatePickerSheet({
  visible,
  value,
  onSelect,
  onClose,
}: {
  visible: boolean;
  value: string;
  onSelect: (iso: string) => void;
  onClose: () => void;
}) {
  const c = useAppTheme();
  const { t } = useTranslation();
  const language = useLanguageStore((s) => s.language);
  const locale = LOCALES[language] ?? 'en-US';

  const [viewMonth, setViewMonth] = useState(() => startOfMonth(parseISO(value)));

  // Reopen on the selected day's month.
  useEffect(() => {
    if (visible) setViewMonth(startOfMonth(parseISO(value)));
  }, [visible, value]);

  const todayISO = todayLocalISO();
  const year = viewMonth.getUTCFullYear();
  const month = viewMonth.getUTCMonth();

  let monthLabel = `${year}-${month + 1}`;
  try {
    monthLabel = formatDate(viewMonth, locale, {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
  } catch {
    // keep fallback
  }

  const cells = monthGrid(year, month);

  const pick = (day: number) => {
    onSelect(isoDate(new Date(Date.UTC(year, month, day))));
    onClose();
  };

  return (
    <Sheet visible={visible} onClose={onClose}>
      <YStack px="$4" gap={12}>
        <Stepper
          label={monthLabel}
          onPrev={() => setViewMonth((m) => addMonths(m, -1))}
          onNext={() => setViewMonth((m) => addMonths(m, 1))}
          testID={{ prev: 'picker-prev-month', next: 'picker-next-month' }}
        />

        <XStack>
          {weekdayInitials(locale).map((w, i) => (
            <Text key={i} flex={1} text="center" color={c.muted} fontSize={13} fontWeight="600">
              {w}
            </Text>
          ))}
        </XStack>

        <YStack gap={2}>
          {Array.from({ length: cells.length / 7 }, (_, row) => (
            <XStack key={row}>
              {cells.slice(row * 7, row * 7 + 7).map((day, col) => {
                if (day == null) return <View key={col} flex={1} height={44} />;
                const iso = isoDate(new Date(Date.UTC(year, month, day)));
                const selected = iso === value;
                const isToday = iso === todayISO;
                return (
                  <View key={col} flex={1} items="center">
                    <View
                      width={44}
                      height={44}
                      rounded={22}
                      items="center"
                      justify="center"
                      bg={selected ? c.fill : 'transparent'}
                      borderWidth={isToday && !selected ? 2 : 0}
                      borderColor={c.accent}
                      onPress={() => pick(day)}
                      pressStyle={{ opacity: 0.7 }}
                    >
                      <Text
                        color={selected ? c.onFill : c.text}
                        fontSize={16}
                        fontWeight={selected || isToday ? '700' : '500'}
                      >
                        {day}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </XStack>
          ))}
        </YStack>

        <PillButton
          soft
          testID="picker-today"
          label={t('calendar.today')}
          onPress={() => {
            onSelect(todayISO);
            onClose();
          }}
        />
      </YStack>
    </Sheet>
  );
}
