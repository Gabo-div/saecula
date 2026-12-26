import { useFocusEffect } from '@react-navigation/native';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Animated,
  Easing,
  FlatList,
  LayoutAnimation,
  Pressable,
  ScrollView,
  Text as NativeText,
  type FlatListProps,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type TextInput,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Spinner, View, XStack, YStack } from '@/components/box';
import { Icon } from '@/components/Icon';
import { Sheet } from '@/components/Sheet';
import { Card, IconButton, SearchBox, SectionLabel, Text } from '@/components/ui';
import { splitCitations, type CitedVerse } from '@saecula/shared/src/lib/bibleCitations';
import { splitMatches } from '@saecula/shared/src/lib/matches';
import { PAGE } from '@saecula/shared/src/lib/paragraphPages';
import { readingMode } from '@/lib/readingMode';
import { TAB_BAR_GAP, TAB_BAR_HEIGHT } from '@/navigation/tabs';
import { useBookmarksStore } from '@/store/bookmarksStore';
import { FONT_STEPS, useReaderPrefs } from '@/store/readerPrefsStore';
import { MINI_HEIGHT, MINI_MARGIN, useSelectionStore } from '@/store/selectionUiStore';
import { useAppTheme } from '@/store/themeStore';
import { FONT, serif } from '@/theme/colors';

// A gentle fade+resize so the chrome eases in and out instead of snapping.
const ANIM = LayoutAnimation.create(
  240,
  LayoutAnimation.Types.easeInEaseOut,
  LayoutAnimation.Properties.opacity,
);

// Unicode superscripts give an inline, raised verse/paragraph number (RN has no
// vertical-align for nested Text) while the text still wraps to full width. There is
// none for q.
const SUP: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴',
  '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻',
  a: 'ᵃ', b: 'ᵇ', c: 'ᶜ', d: 'ᵈ', e: 'ᵉ', f: 'ᶠ', g: 'ᵍ', h: 'ʰ', i: 'ⁱ', k: 'ᵏ', l: 'ˡ', m: 'ᵐ',
  n: 'ⁿ', o: 'ᵒ', p: 'ᵖ', r: 'ʳ', s: 'ˢ', t: 'ᵗ', u: 'ᵘ', v: 'ᵛ', x: 'ˣ', y: 'ʸ', z: 'ᶻ',
};
export function superscript(n: number | string): string {
  return String(n)
    .split('')
    .map((d) => SUP[d] ?? d)
    .join('');
}

const MINI_BAR_HEIGHT = 36;

// Where a reader stands in reading mode (see lib/readingMode), for the chrome it
// draws itself; the tab bar is toggled through the navigator's own options. The
// list takes `scroll` as props. `page` stands for what is open: another one comes
// with its chrome, which stays until a finger scrolls. `bottom` is what floats over
// the end of the text, the tab bar or the mini bar; it stays the same in both
// modes, so nothing moves under a thumb. `room` is what has to follow the last row,
// over `bottom`, for it to scroll clear of the sheet that opens when it is picked.
export function useReaderChrome(
  navigation: { setOptions: (o: object) => void },
  inStack: boolean,
  page: unknown,
) {
  const insets = useSafeAreaInsets();
  const [compact, setCompact] = useState(false);
  const [mode] = useState(() =>
    readingMode((hidden) => {
      LayoutAnimation.configureNext(ANIM);
      setCompact(hidden);
    }),
  );
  const [scroll] = useState(() => {
    type ScrollEvent = NativeSyntheticEvent<NativeScrollEvent>;
    const at = ({ nativeEvent: e }: ScrollEvent) =>
      [e.contentOffset.y, e.contentSize.height - e.layoutMeasurement.height] as const;
    return {
      onScroll: (e: ScrollEvent) => mode.scroll(...at(e)),
      onScrollBeginDrag: mode.beginDrag,
      onScrollEndDrag: (e: ScrollEvent) => mode.endDrag(...at(e)),
      scrollEventThrottle: 16,
    };
  });

  // As a side effect of the mode change — never during render, which would update
  // the navigator mid-render.
  useEffect(() => {
    navigation.setOptions({ tabBarStyle: compact ? { display: 'none' } : undefined });
  }, [compact, navigation]);

  useEffect(() => {
    mode.reset();
    mode.jump();
    setCompact(false);
  }, [page, mode]);

  // Reset to full chrome when leaving the screen.
  useFocusEffect(
    useCallback(
      () => () => {
        mode.show();
        setCompact(false);
        navigation.setOptions({ tabBarStyle: undefined });
      },
      [navigation, mode],
    ),
  );

  const bottom = insets.bottom + TAB_BAR_GAP + (inStack ? MINI_BAR_HEIGHT : TAB_BAR_HEIGHT);
  const room = insets.bottom + MINI_MARGIN + MINI_HEIGHT - bottom;
  return { compact, scroll, bottom, room };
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
        <Icon name="chevron-down" size={20} color={c.muted} />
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
  label,
  title,
  text,
  fontSize,
  gap,
  found,
  onPress,
  onCitation,
}: {
  entityId: string;
  number: number; // 0 for a psalm title that the edition does not count
  label?: string; // printed in place of the number: "17a"
  title?: string; // a heading over it
  text: string;
  fontSize: number;
  gap: number;
  found: boolean; // briefly lit after a search or a citation lands on it
  onPress: (entityId: string) => void;
  onCitation?: (verse: CitedVerse) => void; // given, the verses the text cites are links
}) {
  const c = useAppTheme();
  const highlight = useBookmarksStore((s) => s.highlightByEntity[entityId]);
  const selected = useSelectionStore((s) => s.items.some((i) => i.entityId === entityId));
  return (
    <Pressable
      disabled={number === 0}
      onPress={() => onPress(entityId)}
      style={({ pressed }) => ({
        marginHorizontal: -8,
        paddingHorizontal: 8,
        marginBottom: gap,
        borderRadius: 10,
        backgroundColor: found ? c.raised : undefined,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      {title && (
        <NativeText style={{ color: c.muted, fontSize: Math.round(fontSize * 0.8), fontWeight: '600', marginBottom: 6 }}>
          {title}
        </NativeText>
      )}
      <NativeText style={{ color: c.text, fontFamily: FONT.serif, fontSize, lineHeight: Math.round(fontSize * 1.55) }}>
        {number > 0 && (
          <NativeText style={{ color: c.accent, fontFamily: FONT.serifBold }}>{superscript(label ?? number)} </NativeText>
        )}
        {/* Highlight colours are light in every theme, so the text on them is always dark. */}
        <NativeText
          style={{
            color: highlight ? '#17181c' : c.text,
            backgroundColor: highlight,
            textDecorationLine: selected ? 'underline' : 'none',
            textDecorationColor: c.accent,
          }}
        >
          {onCitation
            ? splitCitations(text).map(({ text: part, verse }, i) =>
                verse ? (
                  <NativeText
                    key={i}
                    accessibilityRole="link"
                    style={highlight ? undefined : { color: c.accent }}
                    onPress={() => onCitation(verse)}
                  >
                    {part}
                  </NativeText>
                ) : (
                  part
                ),
              )
            : text}
        </NativeText>
      </NativeText>
    </Pressable>
  );
});

// Rows drawn with the one a list opens at. They have to fill the screen even when
// they are short, or the row can't get to its place.
const ABOVE = 5;
const BELOW = 25;
// How much of the text above shows over the row a list opens at.
const PEEK = 56;
// Android keeps a row in place only while it is mounted, and React Native unmounts it
// if text is added above during a fast scroll. So a list that opens part way down
// keeps all its rows; one that opens at its start only grows at the end.
const KEEP_PLACE = {
  maintainVisibleContentPosition: { minIndexForVisible: 0 },
  removeClippedSubviews: false,
  disableVirtualization: true,
};

// The text of a reader. It opens with row `start` in place, however deep it is:
// only the rows around it are drawn, out of sight until it is where it goes. The
// ones above are added as the reading gets near them, without moving it.
export function ReaderList<T>({
  start: startNow,
  data,
  ListHeaderComponent,
  onStartReached,
  ...props
}: Omit<FlatListProps<T>, 'data'> & { data: T[]; start: number }) {
  const list = useRef<FlatList<T>>(null);
  const [start] = useState(startNow);
  const partWay = start > 0;
  const [first, setFirst] = useState(Math.max(0, Math.min(start - ABOVE, data.length - BELOW)));
  const [open, setOpen] = useState(!partWay);
  const placed = useRef(!partWay);
  const opacity = useRef(new Animated.Value(partWay ? 0 : 1)).current;

  const addAbove = (info: { distanceFromStart: number }) => {
    if (first > 0) setFirst(Math.max(0, first - PAGE));
    else onStartReached?.(info);
  };

  // Not before the fade ends: a scroll takes a while to reach the screen, and rows
  // added above in the meantime would leave it at another one.
  const finishOpening = () => {
    setOpen(true);
    addAbove({ distanceFromStart: 0 });
  };

  const place = () => {
    if (placed.current) return;
    placed.current = true;
    list.current?.scrollToIndex({ index: start - first, animated: false, viewOffset: PEEK });
    if (!placed.current) return;
    Animated.timing(opacity, { toValue: 1, duration: 220, easing: Easing.inOut(Easing.quad), useNativeDriver: true }).start(
      ({ finished }) => finished && finishOpening(),
    );
  };

  return (
    <Animated.View style={{ flex: 1, opacity }}>
      <FlatList
        ref={list}
        data={first > 0 ? data.slice(first) : data}
        // A row stays in place only if the height of those added above it is known, so
        // a whole page of them is drawn as it comes.
        initialNumToRender={!partWay ? undefined : open ? PAGE : ABOVE + BELOW}
        {...(partWay && KEEP_PLACE)}
        ListHeaderComponent={first > 0 ? null : ListHeaderComponent}
        onStartReached={open ? addAbove : undefined}
        onStartReachedThreshold={2}
        onContentSizeChange={place}
        onScrollToIndexFailed={() => {
          // Not measured yet.
          placed.current = false;
          requestAnimationFrame(place);
        }}
        {...props}
      />
    </Animated.View>
  );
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
