import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useFocusEffect } from '@react-navigation/native';
import { memo, useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import {
  LayoutAnimation,
  Pressable,
  ScrollView,
  Text as NativeText,
  type FlatList,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type TextInput,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Spinner, View, XStack, YStack } from 'tamagui';

import { Sheet } from '@/components/Sheet';
import { Card, IconButton, SearchBox, SectionLabel, Text } from '@/components/ui';
import { splitMatches } from '@/lib/matches';
import { TAB_BAR_GAP, TAB_BAR_HEIGHT } from '@/navigation/tabs';
import { useBookmarksStore } from '@/store/bookmarksStore';
import { FONT_STEPS, useReaderPrefs } from '@/store/readerPrefsStore';
import { useSelectionStore } from '@/store/selectionUiStore';
import { useAppTheme } from '@/store/themeStore';
import { FONT, serif } from '@/theme/colors';

// A gentle fade+resize so the chrome eases in and out instead of snapping.
const ANIM = LayoutAnimation.create(
  240,
  LayoutAnimation.Types.easeInEaseOut,
  LayoutAnimation.Properties.opacity,
);

// Unicode superscript digits give an inline, raised verse/paragraph number
// (RN has no vertical-align for nested Text) while the text still wraps to full
// width.
const SUP: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴',
  '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
};
export function superscript(n: number): string {
  return String(n)
    .split('')
    .map((d) => SUP[d] ?? d)
    .join('');
}

// Distance (px) the user must scroll in one direction before the chrome flips.
// Large enough that small nudges don't toggle it.
const THRESHOLD = 72;

const MINI_BAR_HEIGHT = 36;

// Scrolling down collapses a reader's chrome (top header + the bottom tab bar)
// so the text takes over the screen; scrolling up or reaching the top brings it
// back. Toggling needs sustained movement (see THRESHOLD) so a tiny scroll
// won't flip modes. The tab bar is toggled through the navigator's own options.
// `bottom` is what floats over the end of the text: the tab bar, the mini bar
// that replaces it, or nothing when the reader is on a stack.
export function useReaderChrome(navigation: { setOptions: (o: object) => void }, inStack: boolean) {
  const insets = useSafeAreaInsets();
  const [compact, setCompact] = useState(false);
  const compactRef = useRef(false);
  const lastY = useRef(0);
  const acc = useRef(0); // signed distance accumulated since the last flip
  const settling = useRef(false); // true briefly after a flip while layout resettles

  // Show/hide the tab bar and open a settle window as a side effect of the mode
  // change — never during render, which would update the navigator mid-render.
  useEffect(() => {
    navigation.setOptions({ tabBarStyle: compact ? { display: 'none' } : undefined });
  }, [compact, navigation]);

  useEffect(() => {
    settling.current = true;
    const id = setTimeout(() => {
      settling.current = false;
    }, 400);
    return () => clearTimeout(id);
  }, [compact]);

  const apply = useCallback((next: boolean) => {
    if (compactRef.current === next) return;
    compactRef.current = next;
    LayoutAnimation.configureNext(ANIM);
    setCompact(next);
  }, []);

  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const y = e.nativeEvent.contentOffset.y;
      // Just flipped: swallow the layout-shift scroll event and re-baseline.
      if (settling.current) {
        lastY.current = y;
        acc.current = 0;
        return;
      }
      const dy = y - lastY.current;
      lastY.current = y;

      // Near the top, always show the chrome.
      if (y < 24) {
        acc.current = 0;
        apply(false);
        return;
      }
      // Reset the streak when the scroll direction reverses.
      if ((dy > 0 && acc.current < 0) || (dy < 0 && acc.current > 0)) acc.current = 0;
      acc.current += dy;

      if (acc.current > THRESHOLD) {
        apply(true);
        acc.current = 0;
      } else if (acc.current < -THRESHOLD) {
        apply(false);
        acc.current = 0;
      }
    },
    [apply],
  );

  // Reset to full chrome when leaving the screen.
  useFocusEffect(
    useCallback(
      () => () => {
        compactRef.current = false;
        setCompact(false);
        navigation.setOptions({ tabBarStyle: undefined });
      },
      [navigation],
    ),
  );

  const floating = compact ? MINI_BAR_HEIGHT : inStack ? 0 : TAB_BAR_HEIGHT;
  return { compact, onScroll, bottom: insets.bottom + (floating && TAB_BAR_GAP + floating) };
}

// What is open, as a button that changes it, plus the reader's tools.
export function ReaderBar({
  title,
  testID,
  searchTestID,
  onPick,
  onSearch,
  onSettings,
}: {
  title: string;
  testID?: string;
  searchTestID: string;
  onPick: () => void;
  onSearch: () => void;
  onSettings: () => void;
}) {
  const c = useAppTheme();
  return (
    <XStack px="$4" pt={4} pb={10} items="center" gap={8}>
      <XStack
        testID={testID}
        role="button"
        flex={1}
        height={44}
        items="center"
        gap={8}
        pl={18}
        pr={12}
        rounded={22}
        bg={c.bgElevated}
        onPress={onPick}
        pressStyle={{ opacity: 0.75 }}
      >
        <Text color={c.text} fontSize={16} fontWeight="700" flex={1} numberOfLines={1}>
          {title}
        </Text>
        <MaterialCommunityIcons name="chevron-down" size={20} color={c.muted} />
      </XStack>
      <IconButton icon="book-open-outline" onPress={onPick} />
      <IconButton icon="magnify" testID={searchTestID} onPress={onSearch} />
      <IconButton icon="format-size" onPress={onSettings} />
    </XStack>
  );
}

// A verse or paragraph of a reader. A chapter puts well over a hundred of these on
// screen, so each one listens to its own marks and the rest stay still, and they
// are plain React Native views, which cost far less to draw than Tamagui's.
export const Passage = memo(function Passage({
  entityId,
  number,
  text,
  fontSize,
  gap,
  found,
  onPress,
}: {
  entityId: string;
  number: number;
  text: string;
  fontSize: number;
  gap: number;
  found: boolean; // briefly lit after a search or a citation lands on it
  onPress: (number: number) => void;
}) {
  const c = useAppTheme();
  const highlight = useBookmarksStore((s) => s.highlightByEntity[entityId]);
  const selected = useSelectionStore((s) => s.items.some((i) => i.entityId === entityId));
  return (
    <Pressable
      onPress={() => onPress(number)}
      style={({ pressed }) => ({
        marginHorizontal: -8,
        paddingHorizontal: 8,
        marginBottom: gap,
        borderRadius: 10,
        backgroundColor: found ? c.raised : undefined,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <NativeText style={{ color: c.text, fontFamily: FONT.serif, fontSize, lineHeight: Math.round(fontSize * 1.55) }}>
        <NativeText style={{ color: c.accent, fontFamily: FONT.serifBold }}>{superscript(number)} </NativeText>
        {/* Highlight colours are light in every theme, so the text on them is always dark. */}
        <NativeText
          style={{
            color: highlight ? '#17181c' : c.text,
            backgroundColor: highlight,
            textDecorationLine: selected ? 'underline' : 'none',
            textDecorationColor: c.accent,
          }}
        >
          {text}
        </NativeText>
      </NativeText>
    </Pressable>
  );
});

// For a list's onScrollToIndexFailed: the row is not measured yet, so go to about
// where it is and try again once the rows there have been drawn.
export function scrollNearIndex(
  list: RefObject<FlatList | null>,
  { index, averageItemLength }: { index: number; averageItemLength: number },
) {
  list.current?.scrollToOffset({ offset: Math.max(0, averageItemLength * index - 80), animated: true });
  setTimeout(() => {
    // The page may have been turned meanwhile, and asking for a row that a shorter
    // chapter does not have throws.
    if (index < (list.current?.props.data?.length ?? 0)) {
      list.current?.scrollToIndex({ index, animated: true, viewPosition: 0.15 });
    }
  }, 350);
}

// Accessibility sheet: pick the reader's body-text size.
export function ReaderSettingsSheet({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const c = useAppTheme();
  const { t } = useTranslation();
  const { fontScale, setFontScale } = useReaderPrefs();

  return (
    <Sheet visible={visible} onClose={onClose} title={t('reader.accessibility')}>
      <YStack px="$4" gap={10}>
        <SectionLabel>{t('reader.fontSize')}</SectionLabel>
        <XStack gap={8}>
          {FONT_STEPS.map((step) => {
            const active = step === fontScale;
            return (
              <View
                key={step}
                role="button"
                aria-selected={active}
                flex={1}
                height={60}
                rounded={18}
                items="center"
                justify="center"
                bg={active ? c.fill : c.bgElevated}
                onPress={() => setFontScale(step)}
                pressStyle={{ opacity: 0.7 }}
              >
                <Text
                  color={active ? c.onFill : c.text}
                  fontFamily={serif}
                  fontSize={Math.round(20 * step)}
                  fontWeight="600"
                >
                  A
                </Text>
              </View>
            );
          })}
        </XStack>
      </YStack>
    </Sheet>
  );
}

// One normalized search hit: a title (reference) over a snippet, keyed for nav.
export interface SearchItem {
  key: string;
  title: string;
  snippet: string;
}

// A debounced full-text search sheet reused by both readers. The caller
// supplies the search (normalizing results) and what to do on a pick.
export function ReaderSearchSheet({
  visible,
  onClose,
  onSearch,
  onPick,
}: {
  visible: boolean;
  onClose: () => void;
  onSearch: (q: string) => Promise<SearchItem[]>;
  onPick: (item: SearchItem) => void;
}) {
  const c = useAppTheme();
  const { t } = useTranslation();
  const [q, setQ] = useState('');
  const [items, setItems] = useState<SearchItem[]>([]);
  const [loading, setLoading] = useState(false);
  const gen = useRef(0);
  const input = useRef<TextInput>(null);
  const searchRef = useRef(onSearch);
  searchRef.current = onSearch;

  const query = q.trim();
  // A bare number is a valid one-character query (jump to a paragraph); text
  // otherwise needs two letters.
  const active = query.length >= 2 || /^\d+$/.test(query);

  useEffect(() => {
    if (!active) {
      setItems([]);
      setLoading(false);
      return;
    }
    const my = ++gen.current;
    setLoading(true);
    const id = setTimeout(() => {
      searchRef
        .current(query)
        .then((res) => {
          if (my === gen.current) setItems(res);
        })
        .catch(() => {
          if (my === gen.current) setItems([]);
        })
        .finally(() => {
          if (my === gen.current) setLoading(false);
        });
    }, 300);
    return () => clearTimeout(id);
  }, [q]);

  useEffect(() => {
    if (!visible) {
      setQ('');
      setItems([]);
      gen.current += 1;
    }
  }, [visible]);

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('reader.search')}
      maxHeight="88%"
      avoidKeyboard
      // autoFocus does not raise the keyboard inside an Android modal.
      onShow={() => input.current?.focus()}
    >
      <YStack px="$4" gap={12} shrink={1}>
        <SearchBox
          ref={input}
          testID="reader-search-input"
          value={q}
          onChangeText={setQ}
          placeholder={t('reader.searchPlaceholder')}
          right={loading ? <Spinner color={c.accent} /> : undefined}
        />

        {!active || (!loading && items.length === 0) ? (
          <Text color={c.muted} px={4} pb={12} fontSize={15}>
            {active ? t('reader.noResults') : t('reader.searchHint')}
          </Text>
        ) : (
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 10 }}>
            {items.map((it) => (
              <Card
                key={it.key}
                testID="search-result"
                px={18}
                py={14}
                gap={4}
                onPress={() => onPick(it)}
                pressStyle={{ opacity: 0.75 }}
              >
                <Text color={c.accent} fontSize={14} fontWeight="700">
                  {it.title}
                </Text>
                <Text color={c.text} fontFamily={serif} fontSize={17} lineHeight={25} numberOfLines={3}>
                  {splitMatches(it.snippet, query).map((part, i) =>
                    part.match ? (
                      <Text key={i} color={c.accent} fontFamily={serif} fontWeight="600">
                        {part.text}
                      </Text>
                    ) : (
                      part.text
                    ),
                  )}
                </Text>
              </Card>
            ))}
          </ScrollView>
        )}
      </YStack>
    </Sheet>
  );
}

// The small capsule that stands in for the tab bar while compact, naming what is
// read.
export function ReaderMiniBar({ title }: { title: string }) {
  const insets = useSafeAreaInsets();
  const c = useAppTheme();
  return (
    <View
      position="absolute"
      b={insets.bottom + TAB_BAR_GAP}
      self="center"
      maxW="80%"
      height={MINI_BAR_HEIGHT}
      px={18}
      justify="center"
      rounded={MINI_BAR_HEIGHT / 2}
      bg={c.bgElevated}
      borderWidth={1}
      borderColor={c.border}
      pointerEvents="none"
    >
      <Text color={c.text} fontSize={14} fontWeight="700" numberOfLines={1}>
        {title}
      </Text>
    </View>
  );
}
