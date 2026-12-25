import { useFocusEffect } from '@react-navigation/native';
import { File, Paths } from 'expo-file-system';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import * as Sharing from 'expo-sharing';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, BackHandler, Image as RNImage, PixelRatio, Platform, ScrollView, Share, Text as RNText, useWindowDimensions, View as RNView } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { runOnJS } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { View, XStack, YStack } from '@/components/box';
import { Icon } from '@/components/Icon';
import { DEFAULT_PICTURE } from '@/components/DayScreen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { AccentSwatches, PillButton, SectionLabel, Segmented, Text } from '@/components/ui';
import { superscript } from '@/components/ReaderChrome';
import { navigationRef } from '@/navigation/ref';
import { useTabBarSpace } from '@/navigation/tabs';
import { dayImage, useDayStore } from '@/store/dayStore';
import { selectionRangeLabel, useSelectionStore } from '@/store/selectionUiStore';
import { useAppTheme, useThemeStore } from '@/store/themeStore';
import { ACCENTS, ACCENT_KEYS, buildTheme, FONT, type AccentKey, type AppTheme, type ThemeMode } from '@/theme/colors';

const RATIOS = [
  { key: '1:1', ar: 1 },
  { key: '3:4', ar: 3 / 4 },
  { key: '4:5', ar: 4 / 5 },
  { key: '9:16', ar: 9 / 16 },
];

export function ShareScreen() {
  const insets = useSafeAreaInsets();
  const space = useTabBarSpace();
  const c = useAppTheme();
  const { t } = useTranslation();
  const { width, height } = useWindowDimensions();
  const [ratio, setRatio] = useState<number>(3 / 4);
  // Card theme + accent, independent of the app's — default to the app's.
  const appMode = useThemeStore((s) => s.mode);
  const appAccent = useThemeStore((s) => s.accent);
  const [cardMode, setCardMode] = useState<ThemeMode>(appMode);
  const [cardAccent, setCardAccent] = useState<AccentKey>(appAccent);
  const cardTheme = useMemo(() => buildTheme(cardMode, cardAccent), [cardMode, cardAccent]);
  const [bgOn, setBgOn] = useState(true);
  const [overlay, setOverlay] = useState(0); // scrim opacity over the image
  const imageUrl = useDayStore((s) => dayImage(s).url);
  const attribution = useDayStore((s) => dayImage(s).attribution);

  const items = useSelectionStore((s) => s.items);
  const headerPrefix = useSelectionStore((s) => s.headerPrefix);
  const share = useSelectionStore((s) => s.share);
  const setSharing = useSelectionStore((s) => s.setSharing);
  const clearSelection = useSelectionStore((s) => s.clear);
  const cardRef = useRef<any>(null);

  // Hidden tab → no back stack; go straight to the reader we came from.
  const goBack = () => navigationRef.navigate(share ? 'Bible' : 'Catechism');

  // Hide the global selection sheet while this page is up; on leave, end the
  // sharing session and drop the selection.
  useFocusEffect(
    useCallback(() => {
      setSharing(true);
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        goBack();
        return true;
      });
      return () => {
        sub.remove();
        setSharing(false);
        clearSelection();
      };
    }, [setSharing, clearSelection]),
  );

  // Nothing to share (e.g. selection cleared) — leave.
  useEffect(() => {
    if (items.length === 0) goBack();
  }, [items.length]);
  if (items.length === 0) return null;

  const label = selectionRangeLabel(items, headerPrefix);
  // All selected passages run together as one quote with a single reference.
  // The image shows small inline verse numerals (like the reader); the text
  // share stays clean (no numerals).
  const plainQuote = items.map((i) => i.text).join(' ');
  const shareText = `“${plainQuote}” — ${label}`;

  const shareTextOut = async () => {
    await Share.share({ message: shareText });
  };

  const shareImage = async () => {
    if (!cardRef.current) return;
    try {
      // Native TurboModule, absent in Expo Go — load on demand.
      const { captureRef } = await import('react-native-view-shot');
      const uri = await captureRef(cardRef, { format: 'png', quality: 1, result: 'tmpfile' });
      if (!(await Sharing.isAvailableAsync())) {
        Alert.alert(t('bookmarks.imageSaveError'));
        return;
      }
      // Give the shared file a readable name (e.g. "Saecula-John-3-16.png").
      const name = `Saecula ${label}`.replace(/[\s:,–]+/g, '-').replace(/-+$/g, '');
      const dest = new File(Paths.cache, `${name}.png`);
      try {
        dest.delete();
      } catch {
        // no prior file
      }
      await new File(uri).copy(dest);
      await Sharing.shareAsync(dest.uri, { mimeType: 'image/png', dialogTitle: t('bookmarks.share') });
      if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {
      Alert.alert(t('bookmarks.imageSaveError'));
    }
  };

  const card = { ratio, items, label, c: cardTheme, imageUrl, attribution, bgOn, overlay };

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 8 }}>
      <ScreenHeader title={t('bookmarks.share')} onBack={goBack} />

      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: space, gap: 20 }}>
        {/* On-screen preview (scaled down). */}
        <View self="center" rounded={22} overflow="hidden">
          <ShareCard {...card} width={Math.min(width - 40, height * 0.42 * ratio)} />
        </View>

        {/* Real card rendered off-screen. view-shot captures at
            (dp × pixelRatio) px, so we render at 1080/pixelRatio dp to export
            an exactly 1080-wide PNG on any screen density. */}
        <RNView style={{ position: 'absolute', left: -100000, top: 0 }} pointerEvents="none">
          <ShareCard {...card} width={1080 / PixelRatio.get()} cardRef={cardRef} />
        </RNView>

        <YStack gap={10}>
          <SectionLabel>{t('bookmarks.format')}</SectionLabel>
          <XStack gap={8}>
            {RATIOS.map((r) => {
              const active = r.ar === ratio;
              const h = r.ar === 1 ? 24 : 28;
              return (
                <YStack
                  key={r.key}
                  role="button"
                  aria-selected={active}
                  flex={1}
                  height={76}
                  items="center"
                  justify="center"
                  gap={7}
                  rounded={18}
                  bg={active ? c.fill : c.bgElevated}
                  onPress={() => setRatio(r.ar)}
                  pressStyle={{ opacity: 0.7 }}
                >
                  <View
                    width={Math.round(h * r.ar)}
                    height={h}
                    rounded={5}
                    borderWidth={2}
                    borderColor={active ? c.onFill : c.text}
                  />
                  <Text color={active ? c.onFill : c.text} fontSize={14} fontWeight="700">
                    {r.key}
                  </Text>
                </YStack>
              );
            })}
          </XStack>
        </YStack>

        <YStack gap={10}>
          <SectionLabel>{t('settings.theme')}</SectionLabel>
          <Segmented
            options={(['light', 'dark', 'amoled'] as ThemeMode[]).map((m) => ({ value: m, label: t(`settings.${m}`) }))}
            value={cardMode}
            onChange={setCardMode}
          />
        </YStack>

        <YStack gap={10}>
          <SectionLabel>{t('settings.accent')}</SectionLabel>
          <AccentSwatches
            colors={ACCENT_KEYS.map((key) => ({ key, color: ACCENTS[key].bright }))}
            value={cardAccent}
            onChange={(key) => setCardAccent(key as AccentKey)}
          />
        </YStack>

        <YStack gap={10}>
          <SectionLabel>{t('bookmarks.background')}</SectionLabel>
          <Segmented
            options={[
              { value: false, label: t('bookmarks.bgNone') },
              { value: true, label: t('bookmarks.bgImage') },
            ]}
            value={bgOn}
            onChange={setBgOn}
          />
          {bgOn && (
            <XStack items="center" gap={12} px={4}>
              <Icon name="opacity" size={20} color={c.muted} />
              <View flex={1}>
                <Slider value={overlay} onChange={setOverlay} c={c} />
              </View>
            </XStack>
          )}
        </YStack>

        <YStack gap={10}>
          <PillButton icon="image-outline" label={t('bookmarks.shareImage')} onPress={shareImage} />
          <PillButton soft icon="text-box-outline" label={t('bookmarks.shareText')} onPress={shareTextOut} />
        </YStack>
      </ScrollView>
    </GestureHandlerRootView>
  );
}

// Verse card. All sizes derive from `width` so the on-screen preview and the
// off-screen 1080px capture are visually identical (just scaled).
function ShareCard({
  width,
  ratio,
  items,
  label,
  c,
  cardRef,
  imageUrl,
  attribution,
  bgOn,
  overlay,
}: {
  width: number;
  ratio: number;
  items: { number: number; label?: string; text: string }[];
  label: string;
  c: AppTheme;
  cardRef?: React.RefObject<any>;
  imageUrl?: string;
  attribution?: string;
  bgOn: boolean;
  overlay: number;
}) {
  const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;
  const pad = width * 0.075;
  return (
    <RNView
      ref={cardRef}
      collapsable={false}
      style={{
        width,
        aspectRatio: ratio,
        backgroundColor: c.bg,
        justifyContent: 'flex-end',
        paddingTop: pad,
        overflow: 'hidden',
      }}
    >
      {bgOn && (
        <>
          <RNImage source={imageUrl ? { uri: imageUrl } : DEFAULT_PICTURE} resizeMode="cover" style={fill} />
          <RNView style={{ ...fill, backgroundColor: c.bg, opacity: overlay }} />
        </>
      )}
      <RNView style={{ flexShrink: 1, paddingHorizontal: pad, paddingBottom: pad * 0.8 }}>
        {/* Starts above the text and grows with it, so a long passage stays
            readable over any picture. */}
        {bgOn && (
          <LinearGradient
            colors={[`${c.bg}00`, `${c.bg}cc`, c.bg]}
            locations={[0, 0.35, 0.75]}
            style={{ ...fill, top: -width * 0.28 }}
          />
        )}
        <RNText
          adjustsFontSizeToFit
          numberOfLines={24}
          minimumFontScale={0.15}
          style={{
            flexShrink: 1,
            color: c.text,
            fontFamily: FONT.serif,
            fontSize: width * 0.07,
            lineHeight: width * 0.098,
          }}
        >
          {items.map((it, idx) => (
            <RNText key={idx}>
              {items.length > 1 && <RNText style={{ color: c.accent }}>{superscript(it.label ?? it.number)} </RNText>}
              {it.text}
              {idx < items.length - 1 ? ' ' : ''}
            </RNText>
          ))}
        </RNText>
        <RNView style={{ flexDirection: 'row', alignItems: 'baseline', gap: pad, marginTop: width * 0.045 }}>
          <RNText
            numberOfLines={1}
            style={{ flex: 1, color: c.accent, fontFamily: FONT.bold, fontSize: width * 0.044 }}
          >
            {label}
          </RNText>
          <RNText style={{ color: c.text, fontFamily: FONT.bold, fontSize: width * 0.044 }}>Saecula</RNText>
        </RNView>
        {bgOn && imageUrl && attribution ? (
          <RNText
            numberOfLines={1}
            style={{ color: c.muted, fontFamily: FONT.body, fontSize: width * 0.024, marginTop: width * 0.015 }}
          >
            {attribution}
          </RNText>
        ) : null}
      </RNView>
    </RNView>
  );
}

function Slider({
  value,
  onChange,
  c,
}: {
  value: number;
  onChange: (v: number) => void;
  c: any;
}) {
  const [w, setW] = useState(1);
  const set = (x: number) => onChange(Math.max(0, Math.min(1, x / w)));
  const pan = Gesture.Pan()
    .onBegin((e) => runOnJS(set)(e.x))
    .onChange((e) => runOnJS(set)(e.x));
  return (
    <GestureDetector gesture={pan}>
      <RNView
        onLayout={(e) => setW(e.nativeEvent.layout.width)}
        style={{ height: 36, justifyContent: 'center' }}
        hitSlop={{ top: 12, bottom: 12 }}
      >
        <RNView style={{ height: 4, borderRadius: 2, backgroundColor: c.border }} />
        <RNView style={{ position: 'absolute', left: 0, height: 4, borderRadius: 2, backgroundColor: c.accent, width: `${value * 100}%` }} />
        <RNView style={{ position: 'absolute', left: `${value * 100}%`, marginLeft: -9, width: 18, height: 18, borderRadius: 9, backgroundColor: c.accent }} />
      </RNView>
    </GestureDetector>
  );
}
