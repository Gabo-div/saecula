import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';

import { View, XStack, YStack } from '@/components/box';
import { Icon } from '@/components/Icon';
import { DayScreen } from '@/components/DayScreen';
import { Chevron, Text, type IconName } from '@/components/ui';
import { useToday } from '@/lib/useToday';
import { formatDate } from '@saecula/shared/src/lib/dates';
import { capitalize } from '@saecula/shared/src/lib/text';
import type { CalendarStackParamList, RootTabParamList } from '@/navigation/RootTabs';
import { useDayStore } from '@/store/dayStore';
import { useLanguageStore } from '@/store/languageStore';
import { useAppTheme } from '@/store/themeStore';
import { liturgicalColor } from '@saecula/shared/src/theme/liturgical';

// The Calendar hub is nested in a stack inside the Calendar tab, so its
// navigation prop composes both.
type Props = CompositeScreenProps<
  NativeStackScreenProps<CalendarStackParamList, 'CalendarHome'>,
  BottomTabScreenProps<RootTabParamList>
>;

const LOCALES: Record<string, string> = { en: 'en-US', es: 'es-ES', la: 'la' };

function SectionCard({
  icon,
  title,
  description,
  onPress,
}: {
  icon: IconName;
  title: string;
  description: string;
  onPress: () => void;
}) {
  const c = useAppTheme();
  return (
    <XStack
      role="button"
      items="center"
      gap={16}
      p={18}
      rounded={22}
      bg={c.bgElevated}
      onPress={onPress}
      pressStyle={{ opacity: 0.75 }}
    >
      <View width={46} height={46} rounded={23} bg={c.raised} items="center" justify="center">
        <Icon name={icon} size={24} color={c.accent} />
      </View>
      <YStack flex={1} gap={2}>
        <Text color={c.text} fontSize={18} fontWeight="700">
          {title}
        </Text>
        <Text color={c.muted} fontSize={14}>
          {description}
        </Text>
      </YStack>
      <Chevron />
    </XStack>
  );
}

export function CalendarHubScreen({ navigation }: Props) {
  const c = useAppTheme();
  const { t } = useTranslation();
  const language = useLanguageStore((s) => s.language);
  const celebration = useDayStore((s) => s.calendar?.celebrations[0]);

  const date = new Date(`${useToday()}T00:00:00`);
  const format = (options: Intl.DateTimeFormatOptions) => {
    try {
      return capitalize(formatDate(date, LOCALES[language] ?? 'en-US', options));
    } catch {
      return '';
    }
  };

  return (
    <DayScreen title={t('calendar.title')}>
      <YStack px="$4" gap={10}>
        <YStack px={2} pb={12} gap={4}>
          <Text color={c.text} fontSize={30} lineHeight={36} fontWeight="800" letterSpacing={-0.5}>
            {format({ day: 'numeric', month: 'long' })}
          </Text>
          <XStack items="center" gap={8}>
            {celebration && (
              <View width={10} height={10} rounded={5} bg={liturgicalColor(celebration.colors[0])} />
            )}
            <Text color={c.text} fontSize={16}>
              {[format({ weekday: 'long' }), celebration?.season_name].filter(Boolean).join(', ')}
            </Text>
          </XStack>
        </YStack>

        <SectionCard
          icon="book-open-outline"
          title={t('calendar.readings')}
          description={t('calendar.readingsDesc')}
          onPress={() => navigation.navigate('DailyReadings')}
        />
        <SectionCard
          icon="account-group-outline"
          title={t('calendar.saints')}
          description={t('calendar.saintsDesc')}
          onPress={() => navigation.navigate('SaintsCalendar')}
        />
        <SectionCard
          icon="candle"
          title={t('calendar.celebrations')}
          description={t('calendar.celebrationsDesc')}
          onPress={() => navigation.navigate('Celebrations')}
        />
      </YStack>
    </DayScreen>
  );
}
