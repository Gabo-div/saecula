import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Separator, Spinner, Text, View, XStack, YStack } from 'tamagui';

import { fetchBooks, fetchChapter, fetchTranslations, searchBible } from '@/api/client';
import { Sheet } from '@/components/Sheet';
import {
  ReaderMiniBar,
  ReaderSearchSheet,
  ReaderSettingsSheet,
  ReaderTitle,
  superscript,
  useReaderChrome,
  type SearchItem,
} from '@/components/ReaderChrome';
import { HeaderIconButton, ScreenHeader } from '@/components/ScreenHeader';
import { adjacentChapter, type ChapterRef } from '@/lib/chapters';
import type { AskStackParamList, RootTabParamList } from '@/navigation/RootTabs';
import { useBookmarksStore } from '@/store/bookmarksStore';
import { useLanguageStore } from '@/store/languageStore';
import { useReaderPrefs } from '@/store/readerPrefsStore';
import { useReaderStore } from '@/store/readerStore';
import { useSelectionStore } from '@/store/selectionUiStore';
import { useStreakStore } from '@/store/streakStore';
import { useAppTheme } from '@/store/themeStore';
import { serif } from '@/theme/colors';
import type { Book, ChapterResponse, Translation } from '@/types/api';

// ---------------------------------------------------------------------------
// Book + chapter + translation picker (modal)
// ---------------------------------------------------------------------------

type PickerStep = 'book' | 'chapter';

function BookPicker({
  visible,
  books,
  translations,
  onClose,
}: {
  visible: boolean;
  books: Book[];
  translations: Translation[];
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { translationId, setLocation, setTranslation } = useReaderStore();
  const language = useLanguageStore((s) => s.language);
  const c = useAppTheme();

  const [step, setStep] = useState<PickerStep>('book');
  const [pickedBook, setPickedBook] = useState<Book | null>(null);

  // The list interleaves testament section headers with books.
  const rows = useMemo(() => {
    const out: Array<{ type: 'header'; title: string } | { type: 'book'; book: Book }> = [];
    let lastTestament = '';
    for (const book of books) {
      if (book.testament !== lastTestament) {
        lastTestament = book.testament;
        out.push({
          type: 'header',
          title: book.testament === 'OT' ? t('bible.oldTestament') : t('bible.newTestament'),
        });
      }
      out.push({ type: 'book', book });
    }
    return out;
  }, [books, t]);

  const close = () => {
    setStep('book');
    setPickedBook(null);
    onClose();
  };

  return (
    <Sheet visible={visible} onClose={close} grabber={false} maxHeight="85%" padBottom={8}>
      <XStack items="center" px="$4" py="$3" gap="$3">
        {step === 'chapter' && (
          <MaterialCommunityIcons
            name="chevron-left"
            size={26}
            color={c.accent}
            onPress={() => setStep('book')}
          />
        )}
        <Text color={c.strong} fontFamily={serif} fontSize={18} fontWeight="600">
          {step === 'book'
            ? t('bible.bookAndVersion')
            : (pickedBook ? `${pickedBook.name} — ` : '') + t('bible.chapter')}
        </Text>
        <View ml="auto">
          <MaterialCommunityIcons name="close" size={24} color={c.muted} onPress={close} />
        </View>
      </XStack>
      <Separator borderColor={c.border} />

      {step === 'book' ? (
        <>
          {/* Version selector */}
          {translations.length > 0 && (
            <YStack px="$4" py="$3" gap="$2">
              <Text color={c.muted} fontSize={11} letterSpacing={2}>
                {t('bible.version').toUpperCase()}
              </Text>
              <XStack gap="$2" flexWrap="wrap">
                {translations.map((t) => {
                  const active =
                    translationId === t.id || (translationId === '' && t.language_code === language);
                  return (
                    <XStack
                      key={`${t.id}-${t.language_code}`}
                      px="$3"
                      py="$2"
                      rounded={18}
                      bg={active ? c.accent : 'transparent'}
                      borderWidth={1}
                      borderColor={active ? c.accent : c.border}
                      onPress={() => setTranslation(t.id)}
                      pressStyle={{ opacity: 0.7 }}
                    >
                      <Text color={active ? c.bg : c.strong} fontSize={12}>
                        {t.id.replace(/_/g, ' ').toUpperCase()} · {t.language_code.toUpperCase()}
                      </Text>
                    </XStack>
                  );
                })}
              </XStack>
            </YStack>
          )}
          <Separator borderColor={c.border} />

          <FlatList
            data={rows}
            keyExtractor={(row, i) => (row.type === 'book' ? row.book.code : `h-${i}`)}
            renderItem={({ item }) =>
              item.type === 'header' ? (
                <Text
                  px="$4"
                  pt="$4"
                  pb="$2"
                  color={c.accent}
                  fontSize={11}
                  letterSpacing={2}
                  fontWeight="700"
                >
                  {item.title.toUpperCase()}
                </Text>
              ) : (
                <XStack
                  testID={`book-${item.book.code}`}
                  px="$4"
                  py="$3"
                  items="center"
                  onPress={() => {
                    setPickedBook(item.book);
                    setStep('chapter');
                  }}
                  pressStyle={{ bg: c.bg }}
                >
                  <Text color={c.strong} fontSize={15}>
                    {item.book.name}
                  </Text>
                  <Text ml="auto" color={c.muted} fontSize={12}>
                    {item.book.chapters} {t('bible.chaptersAbbr')}
                  </Text>
                </XStack>
              )
            }
          />
        </>
      ) : (
        pickedBook && (
          <ScrollView contentContainerStyle={{ padding: 16 }}>
            <XStack flexWrap="wrap" gap="$2">
              {Array.from({ length: pickedBook.chapters }, (_, i) => i + 1).map((n) => (
                <View
                  testID={`chapter-${n}`}
                  key={n}
                  width={52}
                  height={52}
                  rounded={10}
                  bg={c.bg}
                  borderWidth={1}
                  borderColor={c.border}
                  items="center"
                  justify="center"
                  onPress={() => {
                    setLocation(pickedBook.code, n);
                    close();
                  }}
                  pressStyle={{ borderColor: c.accent }}
                >
                  <Text color={c.strong} fontSize={15}>
                    {n}
                  </Text>
                </View>
              ))}
            </XStack>
          </ScrollView>
        )
      )}
    </Sheet>
  );
}

// ChapterButton turns the page at the end of a chapter, naming where it goes.
function ChapterButton({
  to,
  icon,
  testID,
}: {
  to: ChapterRef | null;
  icon: 'chevron-left' | 'chevron-right';
  testID: string;
}) {
  const c = useAppTheme();
  const setLocation = useReaderStore((s) => s.setLocation);
  if (!to) return <View />;
  return (
    <XStack
      testID={testID}
      flexDirection={icon === 'chevron-left' ? 'row' : 'row-reverse'}
      items="center"
      gap="$1"
      px="$3"
      py="$2.5"
      rounded={20}
      bg={c.bgElevated}
      borderWidth={1}
      borderColor={c.border}
      onPress={() => setLocation(to.code, to.chapter)}
      pressStyle={{ borderColor: c.accent }}
    >
      <MaterialCommunityIcons name={icon} size={20} color={c.accent} />
      <Text color={c.strong} fontSize={14}>
        {to.name} {to.chapter}
      </Text>
    </XStack>
  );
}

// ---------------------------------------------------------------------------
// Reader
// ---------------------------------------------------------------------------

// BibleScreen lives on the Bible tab and on the Ask stack (when a chat
// citation jumps here). Only the stack context shows a back chevron.
type Props =
  | BottomTabScreenProps<RootTabParamList, 'Bible'>
  | NativeStackScreenProps<AskStackParamList, 'Bible'>;

export function BibleScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const c = useAppTheme();
  const { t } = useTranslation();
  const inStack = navigation.getState().type === 'stack';
  const language = useLanguageStore((s) => s.language);
  const { bookCode, chapter, translationId, targetVerse, setLocation, clearTarget } =
    useReaderStore();
  const { compact, onScroll } = useReaderChrome(navigation);
  const fontScale = useReaderPrefs((s) => s.fontScale);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  // Scroll-to-verse: onLayout records each verse's y offset; a search pick
  // scrolls there and highlights it briefly.
  const scrollRef = useRef<ScrollView>(null);
  const verseY = useRef<Record<number, number>>({});
  const targetRef = useRef<number | null>(null);
  const [highlight, setHighlight] = useState<number | null>(null);

  const doScroll = useCallback(
    (num: number) => {
      const y = verseY.current[num];
      if (y == null) return;
      scrollRef.current?.scrollTo({ y: Math.max(0, y - 16), animated: true });
      setHighlight(num);
      clearTarget();
      targetRef.current = null;
    },
    [clearTarget],
  );

  const onVerseLayout = useCallback(
    (num: number, y: number) => {
      verseY.current[num] = y;
      if (num === targetRef.current) doScroll(num);
    },
    [doScroll],
  );

  const runSearch = useCallback(
    async (q: string): Promise<SearchItem[]> => {
      const res = await searchBible(q, language, translationId);
      return res.results.map((v) => ({
        key: `${v.book_code}.${v.chapter}.${v.verse}`,
        title: v.reference,
        snippet: v.text,
      }));
    },
    [language, translationId],
  );

  const pickResult = (item: SearchItem) => {
    const [code, ch, vs] = item.key.split('.');
    setLocation(code, Number(ch), Number(vs));
    setSearchOpen(false);
  };

  const vFont = Math.round(17 * fontScale);
  const vLine = Math.round(vFont * 1.6);

  const [books, setBooks] = useState<Book[]>([]);
  const [translations, setTranslations] = useState<Translation[]>([]);
  const [content, setContent] = useState<ChapterResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  const highlightByEntity = useBookmarksStore((s) => s.highlightByEntity);

  // Selection lives in a global store so the sheet renders above the tab bar.
  // Tapping a verse toggles it; the dotted underline marks selected verses.
  const selectedItems = useSelectionStore((s) => s.items);
  const clearSelection = useSelectionStore((s) => s.clear);
  const selectedIds = useMemo(() => new Set(selectedItems.map((i) => i.entityId)), [selectedItems]);

  // Drop the selection when the chapter changes or the reader loses focus, so
  // the global sheet never lingers over another screen.
  useEffect(() => {
    clearSelection();
  }, [bookCode, chapter, clearSelection]);
  useFocusEffect(
    useCallback(
      () => () => {
        // Keep the selection when leaving to the Share page; drop it otherwise.
        if (!useSelectionStore.getState().sharing) clearSelection();
      },
      [clearSelection],
    ),
  );

  // Catalog + editions reload when the language or the selected edition
  // changes, so book names track the chosen version.
  useEffect(() => {
    void (async () => {
      try {
        const [b, t] = await Promise.all([fetchBooks(), fetchTranslations()]);
        setBooks(b.books);
        setTranslations(t.translations);
      } catch {
        // The chapter loads on its own; only the picker is left without books.
      }
    })();
  }, [language, translationId]);

  useEffect(() => {
    // Turning pages quickly leaves several requests in flight; only the one for
    // the chapter on screen counts.
    let current = true;
    setLoading(true);
    setError(null);
    fetchChapter(bookCode, chapter)
      .then((res) => {
        if (!current) return;
        setContent(res);
        useStreakStore.getState().checkin('bible');
      })
      .catch(() => {
        if (current) setError(t('bible.loadError'));
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [bookCode, chapter, translationId, language, t]);

  // A new chapter invalidates the recorded verse offsets.
  useEffect(() => {
    verseY.current = {};
  }, [bookCode, chapter]);

  // Handle a pending scroll target: jump now if the verse is already laid out
  // (same chapter), else onVerseLayout catches it once the chapter renders.
  useEffect(() => {
    targetRef.current = targetVerse;
    if (targetVerse != null && verseY.current[targetVerse] != null) doScroll(targetVerse);
  }, [targetVerse, content, doScroll]);

  // Fade the highlight out after a moment.
  useEffect(() => {
    if (highlight == null) return;
    const id = setTimeout(() => setHighlight(null), 2600);
    return () => clearTimeout(id);
  }, [highlight]);

  const currentBook = books.find((b) => b.code === bookCode);
  const bookName = content?.book_name ?? currentBook?.name ?? '';
  const chapterNo = content?.chapter ?? chapter;
  const title = bookName ? `${bookName} ${chapterNo}` : '…';

  return (
    <View flex={1} bg={c.bg} pt={compact ? insets.top : insets.top + 8}>
      {!compact && (
        <>
          <ScreenHeader
            title={t('bible.title')}
            onBack={inStack ? () => navigation.goBack() : undefined}
          />

          {/* Location chip + tools */}
          <XStack px="$4" py="$2" items="center" gap="$2">
            <XStack
              testID="bible-location"
              flex={1}
              items="center"
              gap="$2"
              px="$3"
              py="$2"
              rounded={20}
              bg={c.bgElevated}
              borderWidth={1}
              borderColor={c.border}
              onPress={() => setPickerOpen(true)}
              pressStyle={{ borderColor: c.accent }}
            >
              <Text color={c.strong} fontSize={14} fontWeight="600" flex={1} numberOfLines={1}>
                {title}
              </Text>
              <MaterialCommunityIcons name="chevron-down" size={18} color={c.accent} />
            </XStack>
            <HeaderIconButton icon="book-open-variant" onPress={() => setPickerOpen(true)} />
            <HeaderIconButton icon="magnify" testID="bible-search" onPress={() => setSearchOpen(true)} />
            <HeaderIconButton icon="dots-vertical" onPress={() => setSettingsOpen(true)} />
          </XStack>

          <Separator borderColor={c.border} mx="$4" />
        </>
      )}

      {/* Verse text */}
      {loading && !content ? (
        <YStack flex={1} items="center" justify="center">
          <Spinner size="large" color={c.accent} />
        </YStack>
      ) : error ? (
        <YStack flex={1} items="center" justify="center" px="$6" gap="$3">
          <MaterialCommunityIcons name="book-alert-outline" size={40} color={c.muted} />
          <Text color={c.muted} text="center">
            {error}
          </Text>
        </YStack>
      ) : (
        <ScrollView
          ref={scrollRef}
          key={`${bookCode}.${chapter}.${translationId}`}
          onScroll={onScroll}
          scrollEventThrottle={16}
          contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 32 }}
        >
          <ReaderTitle overline={bookName} main={String(chapterNo)} giant />
          {content?.verses.map((verse) => {
            const hl = highlightByEntity[verse.entity_id];
            const isHighlighted = !!hl;
            const isSelected = selectedIds.has(verse.entity_id);
            return (
              <View
                key={verse.entity_id}
                onLayout={(e) => onVerseLayout(verse.number, e.nativeEvent.layout.y)}
                mb="$3"
                mx={-8}
                px={8}
                rounded={6}
                borderLeftWidth={highlight === verse.number ? 3 : 0}
                borderLeftColor={highlight === verse.number ? c.accent : 'transparent'}
                bg={highlight === verse.number ? c.bgElevated : 'transparent'}
                onPress={() =>
                  useSelectionStore.getState().toggle(
                    {
                      entityId: verse.entity_id,
                      reference: `${bookName} ${chapterNo}:${verse.number}`,
                      text: verse.text,
                      number: verse.number,
                    },
                    { headerPrefix: `${bookName} ${chapterNo}:`, share: { bookName, chapter: chapterNo } },
                  )
                }
                pressStyle={{ opacity: 0.85 }}
              >
                <Text color={c.text} fontFamily={serif} fontSize={vFont} lineHeight={vLine}>
                  <Text color={c.accent} fontWeight="700">
                    {superscript(verse.number)}{' '}
                  </Text>
                  {/* Highlight tints only the text (slightly transparent);
                      selection shows a dotted underline, no block styling. */}
                  <Text
                    style={{
                      backgroundColor: isHighlighted ? `${hl}99` : undefined,
                      textDecorationLine: isSelected ? 'underline' : undefined,
                      textDecorationStyle: 'dotted',
                      textDecorationColor: c.accent,
                    }}
                  >
                    {verse.text}
                  </Text>
                </Text>
              </View>
            );
          })}
          <XStack justify="space-between" gap="$3" pt="$6" pb="$10">
            <ChapterButton to={adjacentChapter(books, bookCode, chapter, -1)} icon="chevron-left" testID="bible-prev-chapter" />
            <ChapterButton to={adjacentChapter(books, bookCode, chapter, 1)} icon="chevron-right" testID="bible-next-chapter" />
          </XStack>
        </ScrollView>
      )}

      {compact && <ReaderMiniBar title={title} />}

      <ReaderSettingsSheet visible={settingsOpen} onClose={() => setSettingsOpen(false)} />

      <ReaderSearchSheet
        visible={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSearch={runSearch}
        onPick={pickResult}
      />

      <BookPicker
        visible={pickerOpen}
        books={books}
        translations={translations}
        onClose={() => setPickerOpen(false)}
      />
    </View>
  );
}
