import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, NativeScrollEvent, NativeSyntheticEvent, RefreshControl, ScrollView, useWindowDimensions } from 'react-native';
import { Spinner, View, XStack, YStack } from 'tamagui';

import { DayScreen } from '@/components/DayScreen';
import { StreakSheet } from '@/components/StreakSheet';
import { Phoenix } from '@/components/Phoenix';
import { IconButton, Text, type IconName } from '@/components/ui';
import { useToday } from '@/lib/useToday';
import { verseProse } from '@/lib/verseText';
import { capitalize } from '@/lib/text';
import type { RootTabParamList } from '@/navigation/RootTabs';
import { useCatechismStore } from '@/store/catechismStore';
import { useDayStore } from '@/store/dayStore';
import { useLanguageStore } from '@/store/languageStore';
import { useReaderStore } from '@/store/readerStore';
import { useStreakStore } from '@/store/streakStore';
import { useAppTheme } from '@/store/themeStore';
import { EMBER, serif } from '@/theme/colors';
import { liturgicalColor } from '@/theme/liturgical';

// Quick actions: equal-width vertical tiles, icon over label.
function QuickAction({
  icon,
  label,
  onPress,
  testID,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  testID?: string;
}) {
  const c = useAppTheme();
  return (
    <YStack
      testID={testID}
      role="button"
      flex={1}
      height={80}
      items="center"
      justify="center"
      gap={6}
      rounded={22}
      bg={c.bgElevated}
      onPress={onPress}
      pressStyle={{ opacity: 0.7 }}
    >
      <MaterialCommunityIcons name={icon} size={26} color={c.accent} />
      <Text color={c.text} fontSize={13} fontWeight="700" numberOfLines={1}>
        {label}
      </Text>
    </YStack>
  );
}

// One page of the carousel: the day's verse or its Catechism paragraph.
function DailyCard({
  width,
  icon,
  label,
  text,
  reference,
  onPress,
}: {
  width: number;
  icon: IconName;
  label: string;
  text: string;
  reference: string;
  onPress: () => void;
}) {
  const c = useAppTheme();
  const light = c.mode === 'light';
  const long = text.length > 90;
  return (
    <YStack width={width} gap={9} items="flex-start" onPress={onPress}>
      <XStack height={28} pl={10} pr={12} rounded={14} items="center" gap={6} bg={light ? c.raised : c.glass}>
        <MaterialCommunityIcons name={icon} size={15} color={c.accent} />
        <Text color={c.text} fontSize={13} fontWeight="700">
          {label}
        </Text>
      </XStack>
      <Text
        color={c.text}
        fontFamily={serif}
        fontSize={long ? 18 : 22}
        lineHeight={long ? 24 : 30}
        height={96}
        numberOfLines={long ? 4 : 3}
      >
        {text}
      </Text>
      <Text color={c.accent} fontSize={15} fontWeight="700">
        {reference}
      </Text>
    </YStack>
  );
}

type Props = BottomTabScreenProps<RootTabParamList, 'Home'>;

// CarouselDot springs between a small dot and an elongated pill so the active
// page transition feels smooth instead of snapping.
function CarouselDot({ active }: { active: boolean }) {
  const c = useAppTheme();
  const anim = useRef(new Animated.Value(active ? 1 : 0)).current;

  useEffect(() => {
    Animated.spring(anim, {
      toValue: active ? 1 : 0,
      useNativeDriver: false,
      friction: 8,
      tension: 60,
    }).start();
  }, [active, anim]);

  return (
    <Animated.View
      style={{
        width: anim.interpolate({ inputRange: [0, 1], outputRange: [6, 22] }),
        height: 6,
        borderRadius: 3,
        backgroundColor: active ? c.accent : c.muted,
      }}
    />
  );
}

const CARD_GAP = 14;

export function HomeScreen({ navigation }: Props) {
  const c = useAppTheme();
  const { t } = useTranslation();
  const language = useLanguageStore((s) => s.language);
  const setLocation = useReaderStore((s) => s.setLocation);
  const streakCurrent = useStreakStore((s) => s.current);
  const [streakOpen, setStreakOpen] = useState(false);
  const { verse: daily, calendar, loading, load } = useDayStore();
  const today = useToday();

  useEffect(() => {
    void useStreakStore.getState().refresh();
  }, []);

  useEffect(() => {
    void load();
  }, [load, language, today]);

  const [carouselIndex, setCarouselIndex] = useState(0);
  const { width: winWidth } = useWindowDimensions();
  // Pages are narrower than the screen so the next card's edge peeks in,
  // hinting the carousel is swipeable.
  const page = winWidth - 42;

  const onCarouselEnd = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      setCarouselIndex(Math.round(e.nativeEvent.contentOffset.x / page));
    },
    [page],
  );

  const openDailyInBible = () => {
    if (daily) {
      setLocation(daily.book_code, daily.chapter, daily.verses[0]?.number);
    }
    navigation.navigate('Bible');
  };

  // Opens the Catechism reader on today's paragraph (if any).
  const dailyParagraph = daily?.catechism_paragraphs?.[0];
  const openDailyInCatechism = () => {
    if (dailyParagraph) {
      useCatechismStore.getState().focus(dailyParagraph.number);
      navigation.navigate('Catechism');
    }
  };

  // The day's main celebration (precedence-ordered) and any distinct saints.
  const cels = calendar?.celebrations ?? [];
  const celebration = cels[0];
  const saints = cels.filter((x) => x.sanctoral && x.id !== celebration?.id);

  return (
    <>
      <DayScreen
        title={t('home.title')}
        pinned
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={c.accent} />}
        right={
          <>
            <XStack
              testID="home-streak"
              role="button"
              items="center"
              gap={6}
              height={44}
              pl={12}
              pr={15}
              rounded={22}
              bg={c.glass}
              onPress={() => setStreakOpen(true)}
              pressStyle={{ opacity: 0.7 }}
            >
              <MaterialCommunityIcons name="fire" size={20} color={EMBER} />
              <Text color={c.onGlass} fontSize={16} fontWeight="700">
                {streakCurrent}
              </Text>
            </XStack>
            <IconButton
              icon="account-outline"
              tone="glass"
              testID="home-profile"
              onPress={() => navigation.navigate('Profile')}
            />
          </>
        }
      >
        {/* Daily cards — a paging carousel of verse + catechism, with dots. */}
        {loading && !daily ? (
          <Spinner size="large" color={c.accent} self="center" height={182} />
        ) : (
          <>
            <ScrollView
              horizontal
              snapToInterval={page}
              decelerationRate="fast"
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: 16, gap: CARD_GAP }}
              onMomentumScrollEnd={onCarouselEnd}
            >
              <DailyCard
                width={page - CARD_GAP}
                icon="book-cross"
                label={t('home.dailyVerse')}
                text={daily ? verseProse(daily.verses.map((v) => v.text).join(' ')) : '—'}
                reference={daily?.reference ?? ''}
                onPress={openDailyInBible}
              />
              {dailyParagraph && (
                <DailyCard
                  width={page - CARD_GAP}
                  icon="book-open-outline"
                  label={t('home.dailyCatechism')}
                  text={dailyParagraph.text}
                  reference={`CCC ${dailyParagraph.number}`}
                  onPress={openDailyInCatechism}
                />
              )}
            </ScrollView>

            {/* Carousel dots — active page springs into an elongated pill */}
            <XStack items="center" justify="center" gap={6} pt={10} pb={14}>
              <CarouselDot active={carouselIndex === 0} />
              {dailyParagraph && <CarouselDot active={carouselIndex === 1} />}
            </XStack>
          </>
        )}

        <XStack px="$4" gap={8}>
          <QuickAction
            icon="candle"
            label={t('home.prayers')}
            testID="home-prayers"
            onPress={() => navigation.navigate('Prayers')}
          />
          <QuickAction
            icon="message-processing-outline"
            label={t('home.ask')}
            onPress={() => navigation.navigate('Ask')}
          />
          <QuickAction
            icon="bookmark-outline"
            label={t('bookmarks.title')}
            onPress={() => navigation.navigate('Profile', { screen: 'SavedVerses' })}
          />
          <QuickAction
            icon="book-cross"
            label={t('home.bible')}
            onPress={() => navigation.navigate('Bible')}
          />
        </XStack>

        {/* Today's celebration, with the phoenix leaning in */}
        {celebration && (
          <YStack
            mx="$4"
            mt={10}
            minH={114}
            pl={18}
            pr={124}
            py={14}
            rounded={22}
            overflow="hidden"
            justify="space-between"
            gap={6}
            bg={c.fill}
            onPress={() => navigation.navigate('Calendar', { screen: 'Celebrations', initial: false })}
            pressStyle={{ opacity: 0.85 }}
          >
            <View
              position="absolute"
              r={-8}
              b={-26}
              width={136}
              height={136}
              rounded={68}
              bg={'rgba(255,255,255,0.65)' as never}
            />
            <View position="absolute" r={4} b={-10}>
              <Phoenix size={108} />
            </View>
            <Text color={c.onFill} fontSize={13} fontWeight="700" opacity={0.8}>
              {t('home.celebrationOfDay')}
            </Text>
            <YStack gap={2}>
              <Text color={c.onFill} fontSize={22} lineHeight={26} fontWeight="800" numberOfLines={2}>
                {celebration.name}
              </Text>
              <XStack items="center" gap={7}>
                <View width={10} height={10} rounded={5} bg={liturgicalColor(celebration.colors[0])} />
                <Text flex={1} color={c.onFill} fontSize={14} fontWeight="600" numberOfLines={1}>
                  {capitalize([celebration.rank_name, celebration.season_name].filter(Boolean).join(', '))}
                </Text>
              </XStack>
              {saints.length > 0 && (
                <Text color={c.onFill} fontSize={14} fontWeight="600" numberOfLines={2}>
                  {saints.map((s) => s.name).join(', ')}
                </Text>
              )}
            </YStack>
          </YStack>
        )}
      </DayScreen>

      <StreakSheet
        visible={streakOpen}
        onClose={() => setStreakOpen(false)}
        onOpenHistory={() => {
          setStreakOpen(false);
          navigation.navigate('Streak');
        }}
      />
    </>
  );
}
