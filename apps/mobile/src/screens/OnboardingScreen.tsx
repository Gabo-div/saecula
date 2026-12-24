import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useWindowDimensions } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { View, XStack, YStack } from 'tamagui';

import { FireHero, PANEL_RADIUS } from '@/components/FireHero';
import { Flame, Phoenix, type PhoenixPose } from '@/components/Phoenix';
import { PillButton, Text, TextLink, type IconName } from '@/components/ui';
import { WeekStrip, localISO, mondayOf } from '@/components/WeekStrip';
import { useAppTheme } from '@/store/themeStore';
import { serif } from '@/theme/colors';

const POSES: PhoenixPose[] = ['hello', 'read', 'rise', 'pray', 'party'];
const LAST = POSES.length - 1;

// The spread wings of `party` need a wider canvas for a bird of the same size.
const PARTY_SCALE = 752 / 580;

// The phoenix sinks into the fire as its page leaves, and rises again with the next.
function Reborn({ pose, index, page, size }: { pose: PhoenixPose; index: number; page: SharedValue<number>; size: number }) {
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateY: interpolate(Math.abs(page.value - index), [0, 0.5], [0, size * 1.1], Extrapolation.CLAMP) },
    ],
  }));
  return (
    <Animated.View style={[{ position: 'absolute', bottom: 0 }, style]}>
      <Phoenix pose={pose} size={pose === 'party' ? size * PARTY_SCALE : size} />
    </Animated.View>
  );
}

// This week, catching fire one day after another once its page is reached.
function BurningWeek({ lit }: { lit: boolean }) {
  const [days, setDays] = useState(0);
  useEffect(() => {
    if (!lit || days === 7) return;
    const timer = setTimeout(() => setDays(days + 1), 140);
    return () => clearTimeout(timer);
  }, [lit, days]);

  const done = Array.from({ length: days }, (_, i) => {
    const day = mondayOf(new Date());
    day.setDate(day.getDate() + i);
    return localISO(day);
  });
  return <WeekStrip done={new Set(done)} />;
}

function Title({ children }: { children: string }) {
  const c = useAppTheme();
  return (
    <Text color={c.text} fontSize={28} lineHeight={33} fontWeight="800" letterSpacing={-0.5} text="center">
      {children}
    </Text>
  );
}

function Body({ children }: { children: string }) {
  const c = useAppTheme();
  return (
    <Text color={c.muted} fontSize={17} lineHeight={24} text="center">
      {children}
    </Text>
  );
}

// What Saecula is and why its mascot is a phoenix, before signing in.
export function OnboardingScreen({ onDone }: { onDone: (next: 'login' | 'register') => void }) {
  const { t } = useTranslation();
  const c = useAppTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const pager = useRef<Animated.ScrollView>(null);
  const [step, setStep] = useState(0);
  const [panel, setPanel] = useState(250);

  const page = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    page.value = e.contentOffset.x / width;
  });
  const heat = useDerivedValue(() => interpolate(page.value, [0, LAST], [0.25, 1], Extrapolation.CLAMP));

  const next = () => {
    pager.current?.scrollTo({ x: (step + 1) * width });
    setStep(step + 1);
  };

  const features: [IconName, string][] = [
    ['book-cross', t('onboarding.doRead')],
    ['candle', t('onboarding.doPray')],
    ['message-processing-outline', t('onboarding.doAsk')],
    ['calendar-blank-outline', t('onboarding.doFollow')],
  ];

  const pages: ReactNode[] = [
    <>
      <Title>{t('onboarding.helloTitle')}</Title>
      <Body>{t('onboarding.helloText')}</Body>
    </>,
    <>
      <Title>{t('onboarding.doTitle')}</Title>
      <YStack self="center" gap={12} pt={4}>
        {features.map(([icon, label]) => (
          <XStack key={icon} items="center" gap={14}>
            <MaterialCommunityIcons name={icon} size={24} color={c.accent} />
            <Text shrink={1} color={c.text} fontSize={17} lineHeight={24} fontWeight="600">
              {label}
            </Text>
          </XStack>
        ))}
      </YStack>
    </>,
    <>
      <Title>{t('onboarding.whyTitle')}</Title>
      <Body>{t('onboarding.whyText')}</Body>
    </>,
    <>
      <Title>{t('onboarding.riseTitle')}</Title>
      <Body>{t('onboarding.riseText')}</Body>
      <YStack gap={6} pt={6}>
        <Text color={c.text} fontFamily={serif} fontSize={19} lineHeight={27} text="center">
          {t('onboarding.riseVerse')}
        </Text>
        <Text color={c.accent} fontSize={15} fontWeight="700" text="center">
          {t('onboarding.riseReference')}
        </Text>
      </YStack>
    </>,
    <>
      <Title>{t('onboarding.streakTitle')}</Title>
      <Body>{t('onboarding.streakText')}</Body>
      <View pt={8}>
        <BurningWeek lit={step === LAST} />
      </View>
    </>,
  ];

  return (
    <View flex={1} bg={c.bg}>
      <StatusBar style="light" />
      <View flex={1}>
        <View position="absolute" t={0} l={0} r={0} b={panel - PANEL_RADIUS}>
          <FireHero heat={heat}>
            {(size) =>
              POSES.map((pose, i) => <Reborn key={pose} pose={pose} index={i} page={page} size={size} />)
            }
          </FireHero>
        </View>
        <View
          position="absolute"
          b={0}
          l={0}
          r={0}
          height={panel}
          bg={c.bg}
          borderTopLeftRadius={PANEL_RADIUS}
          borderTopRightRadius={PANEL_RADIUS}
        />
        {/* The pager covers the picture as well, so a swipe works anywhere. */}
        <Animated.ScrollView
          ref={pager}
          horizontal
          pagingEnabled
          bounces={false}
          overScrollMode="never"
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={onScroll}
          onMomentumScrollEnd={(e) => setStep(Math.round(e.nativeEvent.contentOffset.x / width))}
        >
          {pages.map((content, i) => (
            <View key={POSES[i]} width={width} justify="flex-end">
              <View minH={panel}>
                {/* The panel fits the longest page. */}
                <YStack
                  px={24}
                  pt={28}
                  pb={12}
                  gap={10}
                  onLayout={(e) => {
                    const { height } = e.nativeEvent.layout;
                    setPanel((tallest) => Math.max(tallest, height));
                  }}
                >
                  {content}
                </YStack>
              </View>
            </View>
          ))}
        </Animated.ScrollView>
      </View>

      <YStack px={24} pt={6} pb={insets.bottom + 12} gap={8}>
        <XStack height={22} items="center" justify="center" gap={8} mb={8}>
          {POSES.map((pose, i) => (
            <View key={pose} width={20} height={20} items="center" justify="center">
              {i <= step ? <Flame size={20} /> : <View width={8} height={8} rounded={4} bg={c.raised} />}
            </View>
          ))}
        </XStack>
        {step < LAST ? (
          <>
            <PillButton testID="onboarding-next" label={t('onboarding.next')} onPress={next} />
            <TextLink testID="onboarding-skip" quiet label={t('onboarding.skip')} onPress={() => onDone('login')} />
          </>
        ) : (
          <>
            <PillButton testID="onboarding-register" label={t('login.createAccount')} onPress={() => onDone('register')} />
            <TextLink testID="onboarding-login" label={t('onboarding.haveAccount')} onPress={() => onDone('login')} />
          </>
        )}
      </YStack>
    </View>
  );
}
