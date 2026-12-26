import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Spinner, View, XStack, YStack } from '@/components/box';
import { Icon } from '@/components/Icon';
import { fetchBooks, fetchChapter, fetchTranslations, fetchVerseChapter, searchBible } from '@/api/client';
import { Sheet } from '@/components/Sheet';
import {
  Passage,
  ReaderBar,
  ReaderList,
  ReaderMiniBar,
  ReaderSearchSheet,
  ReaderSettingsSheet,
  useReaderChrome,
  type SearchItem,
} from '@/components/ReaderChrome';
import { ScreenHeader } from '@/components/ScreenHeader';
import { BottomFade, Chip, SectionLabel, Text } from '@/components/ui';
import { EDITIONS } from '@saecula/shared/src/data/editions';
import { adjacentChapter, type ChapterRef } from '@saecula/shared/src/lib/chapters';
import { verseLines, verseProse } from '@saecula/shared/src/lib/verseText';
import type { AskStackParamList, RootTabParamList } from '@/navigation/RootTabs';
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
  const { bookCode, chapter, translationId, setLocation, setTranslation } = useReaderStore();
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
    <Sheet
      visible={visible}
      onClose={close}
      title={step === 'book' ? t('bible.bookAndVersion') : `${pickedBook?.name}, ${t('bible.chapter').toLowerCase()}`}
      onBack={step === 'chapter' ? () => setStep('book') : undefined}
      maxHeight="88%"
      padBottom={8}
    >
      {step === 'book' ? (
        <FlatList
          data={rows}
          keyExtractor={(row, i) => (row.type === 'book' ? row.book.code : `h-${i}`)}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 12 }}
          ListHeaderComponent={
            translations.length > 0 ? (
              <YStack gap={10}>
                <SectionLabel>{t('bible.version')}</SectionLabel>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={{ marginHorizontal: -16 }}
                  contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
                >
                  {translations.map((tr) => (
                    <Chip
                      key={`${tr.id}-${tr.language_code}`}
                      label={`${tr.id.replace(/_/g, ' ')}, ${tr.language_code}`.toUpperCase()}
                      selected={
                        translationId === tr.id || (translationId === '' && tr.language_code === language)
                      }
                      onPress={() => setTranslation(tr.id)}
                    />
                  ))}
                </ScrollView>
              </YStack>
            ) : null
          }
          renderItem={({ item, index }) => {
            if (item.type === 'header') {
              return (
                <View pt={18} pb={10}>
                  <SectionLabel>{item.title}</SectionLabel>
                </View>
              );
            }
            // Each testament reads as one card, drawn row by row so the list
            // still recycles.
            const first = rows[index - 1]?.type === 'header';
            const last = rows[index + 1]?.type !== 'book';
            const current = item.book.code === bookCode;
            return (
              <XStack
                testID={`book-${item.book.code}`}
                role="button"
                minH={54}
                px={18}
                gap={12}
                items="center"
                bg={c.bgElevated}
                borderTopLeftRadius={first ? 22 : 0}
                borderTopRightRadius={first ? 22 : 0}
                borderBottomLeftRadius={last ? 22 : 0}
                borderBottomRightRadius={last ? 22 : 0}
                borderTopWidth={first ? 0 : 1}
                borderTopColor={c.border}
                onPress={() => {
                  setPickedBook(item.book);
                  setStep('chapter');
                }}
                pressStyle={{ opacity: 0.7 }}
              >
                <Text flex={1} color={current ? c.accent : c.text} fontSize={17} fontWeight={current ? '700' : '600'}>
                  {item.book.name}
                </Text>
                <Text color={c.muted} fontSize={14}>
                  {item.book.chapters} {t('bible.chaptersAbbr')}
                </Text>
              </XStack>
            );
          }}
        />
      ) : (
        pickedBook && (
          <ScrollView contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 12 }}>
            <XStack flexWrap="wrap">
              {Array.from({ length: pickedBook.chapters }, (_, i) => i + 1).map((n) => {
                const current = pickedBook.code === bookCode && n === chapter;
                return (
                  <View
                    testID={`chapter-${n}`}
                    key={n}
                    role="button"
                    aria-selected={current}
                    width="16.66%"
                    p={4}
                    onPress={() => {
                      setLocation(pickedBook.code, n);
                      close();
                    }}
                    pressStyle={{ opacity: 0.7 }}
                  >
                    <View height={52} rounded={16} bg={current ? c.fill : c.bgElevated} items="center" justify="center">
                      <Text color={current ? c.onFill : c.text} fontSize={17} fontWeight="700">
                        {n}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </XStack>
          </ScrollView>
        )
      )}
    </Sheet>
  );
}

// ChapterButton turns the page, naming where it goes.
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
  if (!to) return null;
  return (
    <XStack
      testID={testID}
      role="button"
      flexDirection={icon === 'chevron-left' ? 'row' : 'row-reverse'}
      self="flex-start"
      maxW="100%"
      items="center"
      gap={4}
      height={44}
      pl={icon === 'chevron-left' ? 10 : 18}
      pr={icon === 'chevron-left' ? 18 : 10}
      rounded={22}
      bg={c.raised}
      onPress={() => setLocation(to.code, to.chapter)}
      pressStyle={{ opacity: 0.8 }}
    >
      <Icon name={icon} size={22} color={c.text} />
      <Text color={c.text} fontSize={15} fontWeight="700" shrink={1} numberOfLines={1} ellipsizeMode="middle">
        {to.name} {to.chapter}
      </Text>
    </XStack>
  );
}

// EditionNote closes a chapter with where its text comes from.
function EditionNote({ id = '' }: { id?: string }) {
  const c = useAppTheme();
  const { t } = useTranslation();
  const edition = EDITIONS[id];
  if (!edition) return null;
  return (
    <YStack testID="bible-edition" gap={3} mt={14} pt={18} borderTopWidth={1} borderTopColor={c.border}>
      <Text color={c.text} fontSize={15} lineHeight={21} fontWeight="600">
        {edition.title}
      </Text>
      <Text color={c.muted} fontSize={14} lineHeight={20}>
        {edition.rights ? `© ${edition.rights}` : t('bible.publicDomain')}
      </Text>
      <Text color={c.muted} fontSize={14} lineHeight={20}>
        {t('bible.textFrom', { site: edition.site })}
      </Text>
    </YStack>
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
  const { bookCode, chapter, translationId, targetVerse, setLocation, openVerse } = useReaderStore();
  const fontScale = useReaderPrefs((s) => s.fontScale);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const [highlight, setHighlight] = useState<string | null>(null);

  const runSearch = useCallback(
    async (q: string): Promise<SearchItem[]> => {
      const res = await searchBible(q, language, translationId);
      return res.results.map((v) => ({
        key: v.entity_id,
        title: v.reference,
        snippet: verseProse(v.text),
      }));
    },
    [language, translationId],
  );

  const pickResult = (item: SearchItem) => {
    openVerse(item.key);
    setSearchOpen(false);
  };

  const vFont = Math.round(19 * fontScale);

  const [books, setBooks] = useState<Book[]>([]);
  const [translations, setTranslations] = useState<Translation[]>([]);
  // The chapter on screen and the verse it opened at.
  const [opened, setOpened] = useState<{ text: ChapterResponse; verse: string | null } | null>(null);
  // Turning the page keeps the chapter until the next one arrives, but a verse
  // asked for from elsewhere must not show the text read before.
  const content = targetVerse == null ? opened?.text : null;
  const { compact, scroll, bottom, room } = useReaderChrome(navigation, inStack, opened);
  const [error, setError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  // Selection lives in a global store so the sheet renders above the tab bar.
  const clearSelection = useSelectionStore((s) => s.clear);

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
        // Joel has four chapters in some editions and three in others.
        const at = useReaderStore.getState();
        const last = b.books.find((book) => book.code === at.bookCode)?.chapters;
        if (last && at.chapter > last && !at.targetVerse) at.setLocation(at.bookCode, last);
      } catch {
        // The chapter loads on its own; only the picker is left without books.
      }
    })();
  }, [language, translationId]);

  useEffect(() => {
    // Turning pages quickly leaves several requests in flight; only the one for
    // the chapter on screen counts.
    let current = true;
    setError(null);
    (targetVerse ? fetchVerseChapter(targetVerse) : fetchChapter(bookCode, chapter))
      .then((res) => {
        if (!current) return;
        if (targetVerse) {
          // A search or a citation asked for a verse: open its chapter there and
          // light it briefly. Its place then brings this effect back, with the same
          // chapter.
          setOpened({ text: res, verse: targetVerse });
          setHighlight(targetVerse);
          setLocation(bookCode, res.chapter);
          return;
        }
        setOpened((now) => (now?.text === res ? now : { text: res, verse: null }));
        useStreakStore.getState().checkin('bible');
      })
      .catch(() => {
        if (current) setError(t('bible.loadError'));
      });
    return () => {
      current = false;
    };
  }, [bookCode, chapter, targetVerse, translationId, language, setLocation, t]);

  // Have the next chapter ready, so turning the page does not wait for it.
  useEffect(() => {
    const next = content && adjacentChapter(books, content.book_code, content.chapter, 1);
    if (next) fetchChapter(next.code, next.chapter).catch(() => {});
  }, [content, books]);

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

  const toggleVerse = useCallback(
    (entityId: string) => {
      const verse = content?.verses.find((v) => v.entity_id === entityId);
      if (!verse) return;
      useSelectionStore.getState().toggle(
        {
          entityId: verse.entity_id,
          reference: `${bookName} ${chapterNo}:${verse.label ?? verse.number}`,
          text: verseProse(verse.text),
          number: verse.number,
          label: verse.label,
        },
        { headerPrefix: `${bookName} ${chapterNo}:`, share: { bookName, chapter: chapterNo } },
      );
    },
    [content, bookName, chapterNo],
  );

  return (
    <View flex={1} bg={c.bg} pt={compact ? insets.top : insets.top + 8}>
      {!compact && (
        <>
          <ScreenHeader
            title={t('bible.title')}
            onBack={inStack ? () => navigation.goBack() : undefined}
          />

          <ReaderBar
            title={title}
            testID="bible-location"
            searchTestID="bible-search"
            onPick={() => setPickerOpen(true)}
            onSearch={() => setSearchOpen(true)}
            onSettings={() => setSettingsOpen(true)}
          />
        </>
      )}

      {/* Verse text */}
      {error ? (
        <YStack flex={1} items="center" justify="center" px="$6" gap="$3">
          <Icon name="book-alert-outline" size={40} color={c.muted} />
          <Text color={c.muted} fontSize={16} text="center">
            {error}
          </Text>
        </YStack>
      ) : !content ? (
        <YStack flex={1} items="center" justify="center">
          <Spinner size="large" color={c.accent} />
        </YStack>
      ) : (
        <View flex={1}>
          <ReaderList
            key={`${content.book_code}.${content.chapter}.${content.verses[0]?.translation_id}`}
            start={Math.max(0, content.verses.findIndex((v) => v.entity_id === opened?.verse))}
            data={content.verses}
            keyExtractor={(verse) => verse.entity_id}
            {...scroll}
            contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: bottom + 12 }}
            ListHeaderComponent={
              <YStack items="center" pt={4} pb={20}>
                <Text color={c.muted} fontSize={16} fontWeight="600">
                  {bookName}
                </Text>
                <Text color={c.text} fontFamily={serif} fontWeight="600" fontSize={60} lineHeight={70}>
                  {chapterNo}
                </Text>
              </YStack>
            }
            renderItem={({ item }) => (
              <Passage
                entityId={item.entity_id}
                number={item.number}
                label={item.label}
                title={item.title}
                text={verseLines(item.text)}
                fontSize={vFont}
                gap={14}
                found={highlight === item.entity_id}
                onPress={toggleVerse}
              />
            )}
            ListFooterComponent={
              <YStack minH={room} justify="space-between" gap={24}>
                <EditionNote id={content.verses[0]?.translation_id} />
                <View minH={44} maxW="48%">
                  <ChapterButton
                    to={adjacentChapter(books, bookCode, chapter, -1)}
                    icon="chevron-left"
                    testID="bible-prev-chapter"
                  />
                </View>
              </YStack>
            }
          />
          <BottomFade height={bottom + 24} />
          <View position="absolute" b={bottom + 12} r={16} maxW="48%">
            <ChapterButton
              to={adjacentChapter(books, bookCode, chapter, 1)}
              icon="chevron-right"
              testID="bible-next-chapter"
            />
          </View>
        </View>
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
