import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Image, LayoutAnimation, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Separator, Spinner, Text, View, XStack, YStack } from 'tamagui';

import { fetchCatechism, fetchRelated, searchCatechism } from '@/api/client';
import {
  ReaderMiniBar,
  ReaderSearchSheet,
  ReaderSettingsSheet,
  ReaderTitle,
  superscript,
  useReaderChrome,
  type SearchItem,
} from '@/components/ReaderChrome';
import { ScreenHeader, HeaderIconButton } from '@/components/ScreenHeader';
import { Sheet } from '@/components/Sheet';
import { CATECHISM_PARTS, CATECHISM_PROLOGUE, type CatechismEntry } from '@/data/catechism';
import type { AskStackParamList, RootTabParamList } from '@/navigation/RootTabs';
import { useBookmarksStore } from '@/store/bookmarksStore';
import { useCatechismStore } from '@/store/catechismStore';
import { useLanguageStore } from '@/store/languageStore';
import { useSelectionStore } from '@/store/selectionUiStore';
import { useReaderPrefs } from '@/store/readerPrefsStore';
import { useStreakStore } from '@/store/streakStore';
import { useAppTheme } from '@/store/themeStore';
import { serif } from '@/theme/colors';
import type { CatechismParagraph, RelatedNeighbor } from '@/types/api';

const PAGE = 50;
const LANGS = ['en', 'es', 'la'] as const;
type Lang = (typeof LANGS)[number];
const LANG_LABELS: Record<Lang, string> = { en: 'English', es: 'Español', la: 'Latina' };

interface Section {
  from: number;
  to: number;
  label: string;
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
function sectionForParagraph(n: number, lang: Lang): Section {
  if (n >= CATECHISM_PROLOGUE.from && n <= CATECHISM_PROLOGUE.to) {
    return { from: CATECHISM_PROLOGUE.from, to: CATECHISM_PROLOGUE.to, label: CATECHISM_PROLOGUE.label[lang] };
  }
  for (const part of CATECHISM_PARTS) {
    for (const e of part.entries) {
      if (e.from != null && e.to != null && n >= e.from && n <= e.to) {
        return { from: e.from, to: e.to, label: e.label[lang] };
      }
    }
    // A paragraph in a gap between articles (e.g. a chapter intro) falls back
    // to the whole part so the reader still lands in the right pillar.
    if (n >= part.from && n <= part.to) {
      return { from: part.from, to: part.to, label: part.name[lang] };
    }
  }
  return { from: n, to: 2865, label: String(n) };
}

// ---------------------------------------------------------------------------
// Section + translation picker (modal) — mirrors the Bible's book picker.
// Parts are collapsible so the sheet opens compact instead of listing every
// article at once.
// ---------------------------------------------------------------------------

function SectionPicker({
  visible,
  lang,
  onPickLang,
  onPickSection,
  onClose,
}: {
  visible: boolean;
  lang: Lang;
  onPickLang: (l: Lang) => void;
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

  const articleRow = (e: CatechismEntry, key: string, pl: '$6' | '$8') => (
    <XStack
      key={key}
      pl={pl}
      pr="$4"
      py="$2"
      items="center"
      gap="$2"
      onPress={() =>
        e.from != null &&
        e.to != null &&
        onPickSection({ from: e.from, to: e.to, label: e.label[lang] })
      }
      pressStyle={{ bg: c.bg }}
    >
      <Text color={c.strong} fontSize={14} flex={1}>
        {e.label[lang]}
      </Text>
      <Text color={c.muted} fontSize={11}>
        {e.from}–{e.to}
      </Text>
    </XStack>
  );

  return (
    <Sheet visible={visible} onClose={onClose} grabber={false} maxHeight="85%" padBottom={8}>
      <XStack items="center" px="$4" py="$3" gap="$3">
            <Text color={c.strong} fontFamily={serif} fontSize={18} fontWeight="600">
              {t('catechism.title')}
            </Text>
            <View ml="auto">
              <MaterialCommunityIcons name="close" size={24} color={c.muted} onPress={onClose} />
            </View>
          </XStack>
          <Separator borderColor={c.border} />

          {/* Translation selector */}
          <YStack px="$4" py="$3" gap="$2">
            <Text color={c.muted} fontSize={11} letterSpacing={2}>
              {t('catechism.translation').toUpperCase()}
            </Text>
            <XStack gap="$2">
              {LANGS.map((l) => {
                const active = l === lang;
                return (
                  <View
                    key={l}
                    px="$3"
                    py="$2"
                    rounded={18}
                    bg={active ? c.accent : 'transparent'}
                    borderWidth={1}
                    borderColor={active ? c.accent : c.border}
                    onPress={() => onPickLang(l)}
                    pressStyle={{ opacity: 0.7 }}
                  >
                    <Text color={active ? c.bg : c.strong} fontSize={12}>
                      {LANG_LABELS[l]}
                    </Text>
                  </View>
                );
              })}
            </XStack>
          </YStack>
          <Separator borderColor={c.border} />

          <ScrollView contentContainerStyle={{ paddingBottom: 8 }}>
            {/* Prologue — a leaf section */}
            <XStack
              px="$4"
              py="$3"
              items="center"
              gap="$2"
              onPress={() =>
                onPickSection({
                  from: CATECHISM_PROLOGUE.from,
                  to: CATECHISM_PROLOGUE.to,
                  label: CATECHISM_PROLOGUE.label[lang],
                })
              }
              pressStyle={{ bg: c.bg }}
            >
              <Text color={c.strong} fontSize={15} flex={1}>
                {CATECHISM_PROLOGUE.label[lang]}
              </Text>
              <Text color={c.muted} fontSize={11}>
                {CATECHISM_PROLOGUE.from}–{CATECHISM_PROLOGUE.to}
              </Text>
            </XStack>

            {/* The four pillars — collapsible, then collapsible chapters. */}
            {CATECHISM_PARTS.map((part) => {
              const expanded = openPart === part.key;
              return (
                <YStack key={part.key}>
                  <XStack
                    px="$4"
                    py="$3"
                    items="center"
                    gap="$2"
                    bg={expanded ? c.bg : 'transparent'}
                    onPress={() => togglePart(part.key)}
                    pressStyle={{ bg: c.bg }}
                  >
                    <Text color={c.accent} fontFamily={serif} fontSize={13} width={22}>
                      {part.roman}
                    </Text>
                    <Text color={c.strong} fontSize={15} fontWeight="600" flex={1}>
                      {part.name[lang]}
                    </Text>
                    <Text color={c.muted} fontSize={11}>
                      {part.from}–{part.to}
                    </Text>
                    <MaterialCommunityIcons
                      name={expanded ? 'chevron-up' : 'chevron-down'}
                      size={20}
                      color={c.muted}
                    />
                  </XStack>

                  {expanded &&
                    groupEntries(part.entries).map((g, gi) => {
                      if (!g.header) {
                        return g.articles.map((e, ai) =>
                          articleRow(e, `${part.key}-b-${gi}-${ai}`, '$6'),
                        );
                      }
                      const gkey = `${part.key}-${gi}`;
                      const gopen = openGroups.has(gkey);
                      return (
                        <YStack key={gkey}>
                          <XStack
                            pl="$6"
                            pr="$4"
                            py="$2.5"
                            items="center"
                            gap="$2"
                            onPress={() => toggleGroup(gkey)}
                            pressStyle={{ bg: c.bg }}
                          >
                            <Text color={c.muted} fontSize={13} fontStyle="italic" flex={1}>
                              {g.header.label[lang]}
                            </Text>
                            <Text color={c.muted} fontSize={11}>
                              {g.from}–{g.to}
                            </Text>
                            <MaterialCommunityIcons
                              name={gopen ? 'chevron-up' : 'chevron-down'}
                              size={18}
                              color={c.muted}
                            />
                          </XStack>
                          {gopen && g.articles.map((e, ai) => articleRow(e, `${gkey}-${ai}`, '$8'))}
                        </YStack>
                      );
                    })}
                  <Separator borderColor={c.border} opacity={0.5} />
                </YStack>
              );
            })}
          </ScrollView>
    </Sheet>
  );
}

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
  const { compact, onScroll } = useReaderChrome(navigation);
  const fontScale = useReaderPrefs((s) => s.fontScale);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const pFont = Math.round(16 * fontScale);
  const pLine = Math.round(pFont * 1.6);
  const appLang = useLanguageStore((s) => s.language);

  const [lang, setLang] = useState<Lang>(
    (LANGS as readonly string[]).includes(appLang) ? (appLang as Lang) : 'en',
  );
  const [section, setSection] = useState<Section>({
    from: CATECHISM_PROLOGUE.from,
    to: CATECHISM_PROLOGUE.to,
    label: CATECHISM_PROLOGUE.label[lang],
  });
  const [pickerOpen, setPickerOpen] = useState(false);

  const [items, setItems] = useState<CatechismParagraph[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Cited saints/works per paragraph number ([] means fetched, none found).
  const [citations, setCitations] = useState<Record<number, RelatedNeighbor[]>>({});

  // Labels are localized, so drop cached citations when the language changes.
  useEffect(() => {
    setCitations({});
  }, [lang]);

  // Annotate loaded paragraphs with their cited saints/works, one batched
  // related() call per set of newly loaded numbers.
  useEffect(() => {
    const missing = items.map((p) => p.number).filter((n) => citations[n] === undefined);
    if (missing.length === 0) return;
    let cancelled = false;
    fetchRelated(
      missing.map((n) => `CCC.${n}`),
      { kinds: ['Saint', 'Work'] },
    )
      .then((res) => {
        if (cancelled) return;
        setCitations((prev) => {
          const next = { ...prev };
          for (const n of missing) next[n] = res[`CCC.${n}`] ?? [];
          return next;
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [items, citations, lang]);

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
  const hasMore = useRef(true);
  const nextFrom = useRef(section.from);
  const inFlight = useRef(false);
  const gen = useRef(0); // bumped on every fresh load; stale results are ignored

  // Focus a searched paragraph: scroll to it (paging until it's loaded) and
  // highlight it briefly.
  const listRef = useRef<FlatList<CatechismParagraph>>(null);
  const pendingFocus = useRef<number | null>(null);
  const [highlight, setHighlight] = useState<number | null>(null);

  // Verse-style selection (shared sheet, keyed by "CCC.<n>").
  const highlightByEntity = useBookmarksStore((s) => s.highlightByEntity);
  const selectedItems = useSelectionStore((s) => s.items);
  const clearSelection = useSelectionStore((s) => s.clear);
  const selectedIds = useMemo(() => new Set(selectedItems.map((i) => i.entityId)), [selectedItems]);
  useFocusEffect(
    useCallback(
      () => () => {
        if (!useSelectionStore.getState().sharing) clearSelection();
      },
      [clearSelection],
    ),
  );

  const load = useCallback(
    async (fresh: boolean) => {
      if (!fresh && (inFlight.current || !hasMore.current)) return;
      const myGen = fresh ? ++gen.current : gen.current;
      if (fresh) {
        hasMore.current = true;
        nextFrom.current = section.from;
      }
      inFlight.current = true;
      setLoading(true);
      setError(null);
      try {
        const start = fresh ? section.from : nextFrom.current;
        const res = await fetchCatechism(start, section.to, PAGE, lang);
        if (myGen !== gen.current) return; // superseded by a newer fresh load
        useStreakStore.getState().checkin('catechism');
        setItems((prev) => {
          const base = fresh ? [] : prev;
          const seen = new Set(base.map((p) => p.number));
          return [...base, ...res.paragraphs.filter((p) => !seen.has(p.number))];
        });
        hasMore.current = res.has_more;
        if (res.paragraphs.length > 0) {
          nextFrom.current = res.paragraphs[res.paragraphs.length - 1].number + 1;
        }
      } catch {
        if (myGen === gen.current) setError(t('catechism.loadError'));
      } finally {
        if (myGen === gen.current) {
          inFlight.current = false;
          setLoading(false);
        }
      }
    },
    [section, lang, t],
  );

  // Re-scope whenever the section or translation changes.
  useEffect(() => {
    void load(true);
  }, [load]);

  // jumpTo fetches straight to a focused paragraph: the section is fetched in
  // parallel 200-paragraph chunks (the API's max page size) instead of paging
  // forward one small page at a time, so deep targets scroll in ~1 round-trip.
  const jumpTo = useCallback(
    async (target: number) => {
      if (inFlight.current) return;
      inFlight.current = true;
      const myGen = gen.current;
      const chunk = 200;
      const requests: number[] = [];
      for (let f = section.from; f <= target; f += chunk) requests.push(f);
      try {
        const pages = await Promise.all(
          requests.map((f) =>
            fetchCatechism(f, Math.min(f + chunk - 1, section.to), chunk, lang),
          ),
        );
        if (myGen !== gen.current) return; // section changed mid-jump
        const merged = pages.flatMap((p) => p.paragraphs);
        setItems(merged);
        if (merged.length > 0) nextFrom.current = merged[merged.length - 1].number + 1;
        hasMore.current = target < section.to;
      } catch {
        // keep whatever items are loaded; the focus effect will retry
      } finally {
        inFlight.current = false;
      }
    },
    [section, lang],
  );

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
    const n = Number(item.key);
    pendingFocus.current = n;
    setSection(sectionForParagraph(n, lang));
    setSearchOpen(false);
  };

  // Once the section (re)loads, scroll to the pending paragraph; if it isn't
  // loaded yet, jump straight to it (parallel chunks) rather than paging.
  useEffect(() => {
    const n = pendingFocus.current;
    if (n == null) return;
    const index = items.findIndex((p) => p.number === n);
    if (index < 0) {
      if (!inFlight.current) void jumpTo(n);
      return;
    }
    pendingFocus.current = null;
    setHighlight(n);
    requestAnimationFrame(() => {
      listRef.current?.scrollToIndex({ index, animated: true, viewPosition: 0.15 });
    });
  }, [items, jumpTo]);

  // Fade the highlight out after a moment.
  useEffect(() => {
    if (highlight == null) return;
    const id = setTimeout(() => setHighlight(null), 2600);
    return () => clearTimeout(id);
  }, [highlight]);

  // A chat citation deep-link: open the paragraph's section and focus it,
  // reusing the same section-resolution + scroll machinery as search.
  const focusParagraph = useCatechismStore((s) => s.focusParagraph);
  const clearFocus = useCatechismStore((s) => s.clearFocus);
  useEffect(() => {
    if (focusParagraph == null) return;
    pendingFocus.current = focusParagraph;
    setSection(sectionForParagraph(focusParagraph, lang));
    clearFocus();
  }, [focusParagraph, lang, clearFocus]);

  return (
    <View flex={1} bg={c.bg} pt={compact ? insets.top : insets.top + 8}>
      {!compact && (
        <>
          <ScreenHeader
            title={t('catechism.title')}
            onBack={inStack ? () => navigation.goBack() : undefined}
          />

          {/* Section chip + tools */}
          <XStack px="$4" py="$2" items="center" gap="$2">
            <XStack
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
                {section.label}
              </Text>
              <MaterialCommunityIcons name="chevron-down" size={18} color={c.accent} />
            </XStack>
            <HeaderIconButton icon="book-open-variant" onPress={() => setPickerOpen(true)} />
            <HeaderIconButton icon="magnify" testID="catechism-search" onPress={() => setSearchOpen(true)} />
            <HeaderIconButton icon="dots-vertical" onPress={() => setSettingsOpen(true)} />
          </XStack>

          <Separator borderColor={c.border} mx="$4" />
        </>
      )}

      {error && items.length === 0 ? (
        <YStack flex={1} items="center" justify="center" px="$6" gap="$3">
          <MaterialCommunityIcons name="book-alert-outline" size={40} color={c.muted} />
          <Text color={c.muted} text="center">
            {error}
          </Text>
        </YStack>
      ) : (
        <FlatList
          ref={listRef}
          data={items}
          key={`${section.from}.${lang}`}
          keyExtractor={(p) => String(p.number)}
          onScroll={onScroll}
          scrollEventThrottle={16}
          ListHeaderComponent={
            <ReaderTitle overline={t('catechism.title')} main={section.label} />
          }
          contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 32 }}
          onEndReached={() => load(false)}
          onEndReachedThreshold={0.6}
          onScrollToIndexFailed={(info) => {
            // The target row isn't measured yet: approximate its offset, then
            // retry once the list has settled.
            listRef.current?.scrollToOffset({
              offset: Math.max(0, info.averageItemLength * info.index - 80),
              animated: true,
            });
            setTimeout(() => {
              listRef.current?.scrollToIndex({
                index: info.index,
                animated: true,
                viewPosition: 0.15,
              });
            }, 350);
          }}
          renderItem={({ item }) => {
            const entityId = `CCC.${item.number}`;
            const hl = highlightByEntity[entityId];
            const isSelected = selectedIds.has(entityId);
            return (
              <View
                mx={-8}
                px={8}
                mb="$3"
                rounded={6}
                borderLeftWidth={highlight === item.number ? 3 : 0}
                borderLeftColor={highlight === item.number ? c.accent : 'transparent'}
                bg={highlight === item.number ? c.bgElevated : 'transparent'}
                onPress={() =>
                  useSelectionStore.getState().toggle(
                    {
                      entityId,
                      reference: `${t('catechism.title')} ${item.number}`,
                      text: item.text,
                      number: item.number,
                    },
                    { headerPrefix: `${t('catechism.title')} `, share: null },
                  )
                }
                pressStyle={{ opacity: 0.85 }}
              >
                <Text color={c.text} fontFamily={serif} fontSize={pFont} lineHeight={pLine}>
                  <Text color={c.accent} fontWeight="700">
                    {superscript(item.number)}{' '}
                  </Text>
                  <Text
                    style={{
                      backgroundColor: hl ? `${hl}99` : undefined,
                      textDecorationLine: isSelected ? 'underline' : undefined,
                      textDecorationStyle: 'dotted',
                      textDecorationColor: c.accent,
                    }}
                  >
                    {item.text}
                  </Text>
                </Text>
                {(() => {
                  const cit = citations[item.number];
                  if (!cit || cit.length === 0) return null;
                  const saints = cit.filter((n) => n.kind === 'Saint');
                  const works = cit.filter((n) => n.kind === 'Work');
                  return (
                    <XStack flexWrap="wrap" gap="$2" mt="$2.5" items="center">
                      <MaterialCommunityIcons name="format-quote-close" size={14} color={c.accentDim} />
                      {saints.map((s) => (
                        <XStack
                          key={s.id}
                          items="center"
                          gap="$1.5"
                          pl="$1"
                          pr="$2.5"
                          py="$1"
                          rounded="$10"
                          bg={c.bgElevated}
                          borderWidth={1}
                          borderColor={c.border}
                          onPress={(e) => {
                            (e as { stopPropagation?: () => void }).stopPropagation?.();
                            openSaint(s.id);
                          }}
                          pressStyle={{ opacity: 0.7 }}
                        >
                          {s.image_url ? (
                            <Image
                              source={{ uri: s.image_url }}
                              style={{ width: 20, height: 20, borderRadius: 10 }}
                            />
                          ) : (
                            <MaterialCommunityIcons name="account" size={16} color={c.accentDim} />
                          )}
                          <Text color={c.strong} fontSize={12}>
                            {s.label}
                          </Text>
                        </XStack>
                      ))}
                      {works.map((w) => (
                        <Text key={w.id} color={c.muted} fontSize={12} fontStyle="italic">
                          {w.label}
                        </Text>
                      ))}
                    </XStack>
                  );
                })()}
              </View>
            );
          }}
          ListFooterComponent={
            loading ? <Spinner mt="$4" size="large" color={c.accent} /> : <YStack height={8} />
          }
        />
      )}

      {compact && <ReaderMiniBar title={section.label} />}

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
        onPickLang={setLang}
        onPickSection={(s) => {
          pendingFocus.current = null;
          setHighlight(null);
          setSection(s);
          setPickerOpen(false);
        }}
        onClose={() => setPickerOpen(false)}
      />
    </View>
  );
}
