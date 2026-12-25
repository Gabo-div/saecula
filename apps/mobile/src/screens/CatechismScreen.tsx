import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import { memo, useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, LayoutAnimation, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Spinner, View, XStack, YStack } from '@/components/box';
import { Icon } from '@/components/Icon';
import { searchCatechism } from '@/api/client';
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
import { Sheet } from '@/components/Sheet';
import { BottomFade, Card, Check, Chevron, Segmented, Text } from '@/components/ui';
import { CATECHISM_PARTS, CATECHISM_PROLOGUE, type CatechismEntry, type CatechismLang } from '@/data/catechism';
import type { CitedVerse } from '@/lib/bibleCitations';
import { fetchCitedParagraphs, type CitedParagraph } from '@/lib/citedParagraphs';
import { joinPage, pageAfter, pageAround, pageBefore, type Range } from '@/lib/paragraphPages';
import type { AskStackParamList, RootTabParamList } from '@/navigation/RootTabs';
import { useTabBarSpace } from '@/navigation/tabs';
import { useCatechismStore } from '@/store/catechismStore';
import { useLanguageStore } from '@/store/languageStore';
import { useSelectionStore } from '@/store/selectionUiStore';
import { useReaderPrefs } from '@/store/readerPrefsStore';
import { useReaderStore } from '@/store/readerStore';
import { useStreakStore } from '@/store/streakStore';
import { useAppTheme } from '@/store/themeStore';
import { serif } from '@/theme/colors';
import type { CatechismParagraph } from '@/types/api';

const NONE: CitedParagraph[] = [];
const LANGS = ['en', 'es', 'la'] as const satisfies readonly CatechismLang[];
const LANG_LABELS: Record<CatechismLang, string> = { en: 'English', es: 'Español', la: 'Latina' };

interface Section extends Range {
  label: Record<CatechismLang, string>;
}

// What the reader has open: a section and, when it was asked for by its number, the
// paragraph to open it at.
interface Place {
  section: Section;
  number: number | null;
  lang: CatechismLang;
}

// A chapter/section group: a header followed by its articles (or a headerless
// run of articles before the first header). Range spans its articles.
interface Group {
  header: CatechismEntry | null;
  from: number;
  to: number;
  articles: CatechismEntry[];
}

function groupEntries(entries: CatechismEntry[]): Group[] {
  const groups: Group[] = [];
  let cur: Group | null = null;
  for (const e of entries) {
    if (e.header) {
      cur = { header: e, from: Infinity, to: 0, articles: [] };
      groups.push(cur);
    } else if (e.from != null && e.to != null) {
      if (!cur) {
        cur = { header: null, from: Infinity, to: 0, articles: [] };
        groups.push(cur);
      }
      cur.articles.push(e);
      cur.from = Math.min(cur.from, e.from);
      cur.to = Math.max(cur.to, e.to);
    }
  }
  return groups;
}

const easeNext = () => LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);

// The article/section that contains a paragraph number — so a search result
// opens its proper section (with focus on the paragraph) instead of an
// open-ended range from that number.
function sectionForParagraph(n: number): Section {
  if (n >= CATECHISM_PROLOGUE.from && n <= CATECHISM_PROLOGUE.to) {
    return CATECHISM_PROLOGUE;
  }
  for (const part of CATECHISM_PARTS) {
    for (const e of part.entries) {
      if (e.from != null && e.to != null && n >= e.from && n <= e.to) {
        return { from: e.from, to: e.to, label: e.label };
      }
    }
    // A paragraph in a gap between articles (e.g. a chapter intro) falls back
    // to the whole part so the reader still lands in the right pillar.
    if (n >= part.from && n <= part.to) {
      return { from: part.from, to: part.to, label: part.name };
    }
  }
  return { from: n, to: 2865, label: { en: String(n), es: String(n), la: String(n) } };
}

// ---------------------------------------------------------------------------
// Section + translation picker (modal) — mirrors the Bible's book picker.
// Parts are collapsible so the sheet opens compact instead of listing every
// article at once.
// ---------------------------------------------------------------------------

function SectionPicker({
  visible,
  lang,
  section,
  onPickLang,
  onPickSection,
  onClose,
}: {
  visible: boolean;
  lang: CatechismLang;
  section: Section;
  onPickLang: (l: CatechismLang) => void;
  onPickSection: (s: Section) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const c = useAppTheme();
  const [openPart, setOpenPart] = useState<string | null>(null);
  const [openGroups, setOpenGroups] = useState<Set<string>>(new Set());

  const togglePart = (key: string) => {
    easeNext();
    setOpenPart((cur) => (cur === key ? null : key));
  };
  const toggleGroup = (key: string) => {
    easeNext();
    setOpenGroups((cur) => {
      const next = new Set(cur);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const isCurrent = (e: { from?: number; to?: number }) => e.from === section.from && e.to === section.to;

  const articleRow = (e: CatechismEntry, key: string, pl: number) => (
    <XStack
      key={key}
      role="button"
      minH={52}
      pl={pl}
      pr={18}
      py={10}
      items="center"
      gap={12}
      borderTopWidth={1}
      borderTopColor={c.border}
      onPress={() =>
        e.from != null &&
        e.to != null &&
        onPickSection({ from: e.from, to: e.to, label: e.label })
      }
      pressStyle={{ opacity: 0.7 }}
    >
      <YStack flex={1} gap={2}>
        <Text color={isCurrent(e) ? c.accent : c.text} fontSize={16} fontWeight="600">
          {e.label[lang]}
        </Text>
        <Text color={c.muted} fontSize={14}>
          {e.from}–{e.to}
        </Text>
      </YStack>
      {isCurrent(e) && <Check />}
    </XStack>
  );

  return (
    <Sheet visible={visible} onClose={onClose} title={t('catechism.title')} maxHeight="88%" padBottom={8}>
      <View px="$4" pb={14}>
        <Segmented
          options={LANGS.map((l) => ({ value: l, label: LANG_LABELS[l] }))}
          value={lang}
          onChange={onPickLang}
        />
      </View>

      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 12 }}>
        <Card>
          {/* Prologue — a leaf section */}
          <View mt={-1}>
            {articleRow(CATECHISM_PROLOGUE, 'prologue', 18)}
          </View>

          {/* The four pillars — collapsible, then collapsible chapters. */}
          {CATECHISM_PARTS.map((part) => {
            const expanded = openPart === part.key;
            const reading =
              section.from > CATECHISM_PROLOGUE.to && section.from >= part.from && section.to <= part.to;
            return (
              <YStack key={part.key}>
                <XStack
                  role="button"
                  aria-expanded={expanded}
                  minH={64}
                  px={18}
                  py={12}
                  items="center"
                  gap={10}
                  borderTopWidth={1}
                  borderTopColor={c.border}
                  onPress={() => togglePart(part.key)}
                  pressStyle={{ opacity: 0.7 }}
                >
                  <Text color={c.accent} fontFamily={serif} fontSize={17} fontWeight="600" width={28}>
                    {part.roman}
                  </Text>
                  <YStack flex={1} gap={2}>
                    <Text color={reading ? c.accent : c.text} fontSize={17} fontWeight="700">
                      {part.name[lang]}
                    </Text>
                    <Text color={c.muted} fontSize={14}>
                      {part.from}–{part.to}
                    </Text>
                  </YStack>
                  <View rotate={expanded ? '180deg' : '0deg'}>
                    <Chevron down />
                  </View>
                </XStack>

                {expanded &&
                  groupEntries(part.entries).map((g, gi) => {
                    if (!g.header) {
                      return g.articles.map((e, ai) => articleRow(e, `${part.key}-b-${gi}-${ai}`, 32));
                    }
                    const gkey = `${part.key}-${gi}`;
                    const gopen = openGroups.has(gkey);
                    return (
                      <YStack key={gkey}>
                        <XStack
                          role="button"
                          aria-expanded={gopen}
                          minH={52}
                          pl={32}
                          pr={18}
                          py={10}
                          items="center"
                          gap={12}
                          borderTopWidth={1}
                          borderTopColor={c.border}
                          onPress={() => toggleGroup(gkey)}
                          pressStyle={{ opacity: 0.7 }}
                        >
                          <YStack flex={1} gap={2}>
                            <Text color={c.text} fontSize={16} fontWeight="600">
                              {g.header.label[lang]}
                            </Text>
                            <Text color={c.muted} fontSize={14}>
                              {g.from}–{g.to}
                            </Text>
                          </YStack>
                          <View rotate={gopen ? '180deg' : '0deg'}>
                            <Chevron down />
                          </View>
                        </XStack>
                        {gopen && g.articles.map((e, ai) => articleRow(e, `${gkey}-${ai}`, 48))}
                      </YStack>
                    );
                  })}
              </YStack>
            );
          })}
        </Card>
      </ScrollView>
    </Sheet>
  );
}

// A paragraph with the saints and works it cites.
const Paragraph = memo(function Paragraph({
  item,
  fontSize,
  found,
  onPress,
  onCitation,
  onSaint,
}: {
  item: CitedParagraph;
  fontSize: number;
  found: boolean;
  onPress: (item: CatechismParagraph) => void;
  onCitation: (verse: CitedVerse) => void;
  onSaint: (id: string) => void;
}) {
  const c = useAppTheme();
  const saints = item.citations.filter((n) => n.kind === 'Saint');
  const works = item.citations.filter((n) => n.kind === 'Work');
  return (
    <View mb={16}>
      <Passage
        entityId={`CCC.${item.number}`}
        number={item.number}
        text={item.text}
        fontSize={fontSize}
        gap={0}
        found={found}
        onPress={() => onPress(item)}
        onCitation={onCitation}
      />
      {item.citations.length > 0 && (
        <XStack flexWrap="wrap" gap={8} mt={10} items="center">
          {saints.map((s) => (
            <XStack
              key={s.id}
              items="center"
              role="button"
              gap={8}
              height={44}
              pl={6}
              pr={16}
              rounded={22}
              bg={c.bgElevated}
              onPress={() => onSaint(s.id)}
              pressStyle={{ opacity: 0.7 }}
            >
              {s.image_url ? (
                <Image source={{ uri: s.image_url }} style={{ width: 32, height: 32, borderRadius: 16 }} />
              ) : (
                <View width={32} height={32} rounded={16} bg={c.raised} items="center" justify="center">
                  <Icon name="account" size={18} color={c.accent} />
                </View>
              )}
              <Text color={c.text} fontSize={15} fontWeight="600">
                {s.label}
              </Text>
            </XStack>
          ))}
          {works.map((w) => (
            <Text key={w.id} color={c.muted} fontSize={14} fontStyle="italic">
              {w.label}
            </Text>
          ))}
        </XStack>
      )}
    </View>
  );
});

// ---------------------------------------------------------------------------
// Reader
// ---------------------------------------------------------------------------

// CatechismScreen lives on the Catechism tab and on the Ask stack (when a chat
// citation jumps here). Only the stack context shows a back chevron.
type Props =
  | BottomTabScreenProps<RootTabParamList, 'Catechism'>
  | NativeStackScreenProps<AskStackParamList, 'Catechism'>;

export function CatechismScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const c = useAppTheme();
  const { t } = useTranslation();
  const inStack = navigation.getState().type === 'stack';
  const space = useTabBarSpace();
  const fontScale = useReaderPrefs((s) => s.fontScale);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const pFont = Math.round(18 * fontScale);
  const appLang = useLanguageStore((s) => s.language);

  const [place, setPlace] = useState<Place>(() => {
    const lang = (LANGS as readonly string[]).includes(appLang) ? (appLang as CatechismLang) : 'en';
    return { section: CATECHISM_PROLOGUE, number: null, lang };
  });
  const { section, number, lang } = place;
  const { compact, scroll, bottom } = useReaderChrome(navigation, inStack, place);
  const [pickerOpen, setPickerOpen] = useState(false);

  const [loaded, setLoaded] = useState<{ place: Place; items: CitedParagraph[] } | null>(null);
  // Never the paragraphs of the place that was open before.
  const items = loaded?.place === place ? loaded.items : NONE;
  const before = items.length > 0 ? pageBefore(section, items[0].number) : null;
  const after = items.length > 0 ? pageAfter(section, items[items.length - 1].number) : null;
  const [error, setError] = useState<string | null>(null);

  // Saint profiles live on the Explore stack; jump there cross-tab.
  const openSaint = useCallback(
    (id: string) => {
      (navigation.navigate as (name: string, params: unknown) => void)('Explore', {
        screen: 'SaintDetail',
        params: { key: id },
      });
    },
    [navigation],
  );
  const openVerse = useCallback(
    ({ book, chapter, number }: CitedVerse) => {
      useReaderStore.getState().openVerse(`${book}.${chapter}.${number}`);
      (navigation.navigate as (name: string) => void)('Bible');
    },
    [navigation],
  );
  const [highlight, setHighlight] = useState<number | null>(null);

  // Verse-style selection (shared sheet, keyed by "CCC.<n>").
  const clearSelection = useSelectionStore((s) => s.clear);
  const toggleParagraph = useCallback(
    ({ number, text }: CatechismParagraph) => {
      useSelectionStore.getState().toggle(
        {
          entityId: `CCC.${number}`,
          reference: `${t('catechism.title')} ${number}`,
          text,
          number,
        },
        { headerPrefix: `${t('catechism.title')} `, share: null },
      );
    },
    [t],
  );
  useFocusEffect(
    useCallback(
      () => () => {
        if (!useSelectionStore.getState().sharing) clearSelection();
      },
      [clearSelection],
    ),
  );

  useEffect(() => {
    let current = true;
    setError(null);
    fetchCitedParagraphs(pageAround(section, number), lang)
      .then((paragraphs) => {
        if (!current) return;
        setLoaded({ place, items: paragraphs });
        setHighlight(number);
        useStreakStore.getState().checkin('catechism');
      })
      .catch(() => {
        if (current) setError(t('catechism.loadError'));
      });
    return () => {
      current = false;
    };
  }, [place, section, number, lang, t]);

  const extend = async (range: Range | null) => {
    if (!range) return;
    try {
      const paragraphs = await fetchCitedParagraphs(range, lang);
      setLoaded((prev) => (prev?.place === place ? { place, items: joinPage(prev.items, paragraphs) } : prev));
      useStreakStore.getState().checkin('catechism');
    } catch {
      // What is loaded stays; coming back to that end asks again.
    }
  };

  const openParagraph = useCallback((n: number) => {
    setPlace(({ lang }) => ({ section: sectionForParagraph(n), number: n, lang }));
  }, []);

  const runSearch = useCallback(
    async (q: string): Promise<SearchItem[]> => {
      const res = await searchCatechism(q, lang);
      return res.results.map((p) => ({
        key: String(p.number),
        title: `${t('catechism.title')} ${p.number}`,
        snippet: p.snippet,
      }));
    },
    [lang, t],
  );

  const pickResult = (item: SearchItem) => {
    openParagraph(Number(item.key));
    setSearchOpen(false);
  };

  // Fade the highlight out after a moment.
  useEffect(() => {
    if (highlight == null) return;
    const id = setTimeout(() => setHighlight(null), 2600);
    return () => clearTimeout(id);
  }, [highlight]);

  // A chat citation or the day's paragraph, asked for from another screen.
  const focusParagraph = useCatechismStore((s) => s.focusParagraph);
  const clearFocus = useCatechismStore((s) => s.clearFocus);
  useEffect(() => {
    if (focusParagraph == null) return;
    openParagraph(focusParagraph);
    clearFocus();
  }, [focusParagraph, openParagraph, clearFocus]);

  return (
    <View flex={1} bg={c.bg} pt={compact ? insets.top : insets.top + 8}>
      {!compact && (
        <>
          <ScreenHeader
            title={t('catechism.title')}
            onBack={inStack ? () => navigation.goBack() : undefined}
          />

          <ReaderBar
            title={section.label[lang]}
            searchTestID="catechism-search"
            onPick={() => setPickerOpen(true)}
            onSearch={() => setSearchOpen(true)}
            onSettings={() => setSettingsOpen(true)}
          />
        </>
      )}

      {error && items.length === 0 ? (
        <YStack flex={1} items="center" justify="center" px="$6" gap="$3">
          <Icon name="book-alert-outline" size={40} color={c.muted} />
          <Text color={c.muted} fontSize={16} text="center">
            {error}
          </Text>
        </YStack>
      ) : items.length === 0 ? (
        <YStack flex={1} items="center" justify="center">
          <Spinner size="large" color={c.accent} />
        </YStack>
      ) : (
        <View flex={1}>
        <ReaderList
          start={Math.max(0, items.findIndex((p) => p.number === number))}
          data={items}
          keyExtractor={(p) => String(p.number)}
          {...scroll}
          ListHeaderComponent={
            before ? (
              <Spinner my="$4" size="large" color={c.accent} />
            ) : (
              <Text color={c.text} fontSize={26} lineHeight={32} fontWeight="700" letterSpacing={-0.3} pt={6} pb={16}>
                {section.label[lang]}
              </Text>
            )
          }
          contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: space }}
          onStartReached={() => void extend(before)}
          onEndReached={() => void extend(after)}
          onEndReachedThreshold={0.6}
          renderItem={({ item }) => (
            <Paragraph
              item={item}
              fontSize={pFont}
              found={highlight === item.number}
              onPress={toggleParagraph}
              onCitation={openVerse}
              onSaint={openSaint}
            />
          )}
          ListFooterComponent={
            after ? (
              <Spinner mt="$4" size="large" color={c.accent} />
            ) : (
              <View height={56} />
            )
          }
        />
        <BottomFade height={bottom + 24} />
        </View>
      )}

      {compact && <ReaderMiniBar title={section.label[lang]} />}

      <ReaderSettingsSheet visible={settingsOpen} onClose={() => setSettingsOpen(false)} />

      <ReaderSearchSheet
        visible={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSearch={runSearch}
        onPick={pickResult}
      />

      <SectionPicker
        visible={pickerOpen}
        lang={lang}
        section={section}
        onPickLang={(l) => setPlace((prev) => ({ ...prev, lang: l }))}
        onPickSection={(s) => {
          setPlace({ section: s, number: null, lang });
          setPickerOpen(false);
        }}
        onClose={() => setPickerOpen(false)}
      />
    </View>
  );
}
