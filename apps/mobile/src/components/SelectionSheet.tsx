import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, BackHandler, Image, Modal, ScrollView, StyleSheet, TextInput, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Spinner, View, XStack, YStack } from '@/components/box';
import { Icon } from '@/components/Icon';
import { fetchRelated } from '@/api/client';
import { Card, Chevron, IconButton, ListRow, PillButton, Text, TextLink, type IconName } from '@/components/ui';
import { groupLabel } from '@/lib/verseRange';
import { verseProse } from '@/lib/verseText';
import { navigationRef } from '@/navigation/ref';
import { useBookmarksStore } from '@/store/bookmarksStore';
import { useCatechismStore } from '@/store/catechismStore';
import { useReaderStore } from '@/store/readerStore';
import { selectionRangeLabel, useSelectionStore } from '@/store/selectionUiStore';
import { useAppTheme } from '@/store/themeStore';
import { FONT, serif } from '@/theme/colors';
import type { RelatedNeighbor, SavedVerse } from '@/types/api';

const KIND_ICON: Record<string, IconName> = {
  Saint: 'account',
  Work: 'book-open-page-variant-outline',
  Verse: 'book-cross',
  CatechismParagraph: 'book-open-variant',
  LiturgicalDay: 'calendar-star',
};

const HIGHLIGHT_COLORS = ['#F5D063', '#E88B8B', '#7BAFD4', '#8BC68B', '#B39DDB'];
const MINI_HEIGHT = 258;
// The closed sheet floats a little off the edges; open, it reaches them.
const MINI_MARGIN = 8;

export function SelectionSheet() {
  const insets = useSafeAreaInsets();
  const c = useAppTheme();
  const { t } = useTranslation();
  const { height } = useWindowDimensions();
  const { toggleHighlight, updateNote, createGroup, verses } = useBookmarksStore();
  const items = useSelectionStore((s) => s.items);
  const headerPrefix = useSelectionStore((s) => s.headerPrefix);
  const sharing = useSelectionStore((s) => s.sharing);
  const setSharing = useSelectionStore((s) => s.setSharing);
  const onCancel = useSelectionStore((s) => s.clear);

  const [expanded, setExpanded] = useState(false);
  const [tab, setTab] = useState<'saved' | 'related'>('saved');
  const [noteMode, setNoteMode] = useState(false);
  const [noteText, setNoteText] = useState('');
  const noteInput = useRef<TextInput>(null);

  // Related tab: graph neighbors of the (first) selected entity, minus the
  // adjacent-verse FOLLOWS noise. Fetched lazily when the tab is opened.
  const [related, setRelated] = useState<RelatedNeighbor[] | null>(null);
  const [relatedFor, setRelatedFor] = useState<string | null>(null);
  const sourceId = items[0]?.entityId ?? null;

  useEffect(() => {
    if (tab !== 'related' || !expanded || !sourceId || relatedFor === sourceId) return;
    setRelated(null);
    let cancelled = false;
    fetchRelated([sourceId])
      .then((res) => {
        if (cancelled) return;
        setRelated((res[sourceId] ?? []).filter((n) => n.relation !== 'FOLLOWS'));
        setRelatedFor(sourceId);
      })
      .catch(() => {
        if (cancelled) return;
        setRelated([]);
        setRelatedFor(sourceId);
      });
    return () => {
      cancelled = true;
    };
  }, [tab, expanded, sourceId, relatedFor]);

  // A related neighbor opens its own reader: saints → SaintDetail, verses →
  // the Bible at that verse, paragraphs → the Catechism at that paragraph.
  const openNeighbor = (n: RelatedNeighbor) => {
    onCancel();
    if (n.kind === 'Saint') {
      navigationRef.navigate('Explore', { screen: 'SaintDetail', params: { key: n.id } });
    } else if (n.kind === 'Verse') {
      const [book, ch, v] = n.id.split('.');
      if (book && ch && v) {
        useReaderStore.getState().setLocation(book, Number(ch), Number(v));
        navigationRef.navigate('Bible');
      }
    } else if (n.kind === 'CatechismParagraph') {
      const num = Number(n.id.replace('CCC.', ''));
      if (num > 0) {
        useCatechismStore.getState().focus(num);
        navigationRef.navigate('Catechism');
      }
    }
  };

  const isTappable = (kind: string) =>
    kind === 'Saint' || kind === 'Verse' || kind === 'CatechismParagraph';

  const expandedHeight = height - insets.top - 24;
  const progress = useSharedValue(0);

  const snapTo = (toExpanded: boolean) => {
    progress.value = withTiming(toExpanded ? 1 : 0, { duration: 220 });
    setExpanded(toExpanded);
  };

  // Drag anywhere on the sheet to grow/shrink it.
  const pan = Gesture.Pan()
    .activeOffsetY([-12, 12])
    .onEnd((e) => {
      if (e.translationY < -40 || e.velocityY < -400) runOnJS(snapTo)(true);
      else if (e.translationY > 40 || e.velocityY > 400) runOnJS(snapTo)(false);
    });

  const panelStyle = useAnimatedStyle(() => ({
    height: interpolate(progress.value, [0, 1], [MINI_HEIGHT, expandedHeight]),
    bottom: interpolate(progress.value, [0, 1], [MINI_MARGIN + insets.bottom, 0]),
    left: interpolate(progress.value, [0, 1], [MINI_MARGIN, 0]),
    right: interpolate(progress.value, [0, 1], [MINI_MARGIN, 0]),
    borderBottomLeftRadius: interpolate(progress.value, [0, 1], [30, 0]),
    borderBottomRightRadius: interpolate(progress.value, [0, 1], [30, 0]),
  }));
  const scrimStyle = useAnimatedStyle(() => ({ opacity: interpolate(progress.value, [0, 1], [0, 0.55]) }));

  // Reset to the mini state whenever the selection empties (cancel / back /
  // after sharing), so a fresh selection always opens minimized.
  useEffect(() => {
    if (items.length === 0) {
      setExpanded(false);
      setNoteMode(false);
      progress.value = 0;
    }
  }, [items.length, progress]);

  // Android hardware back cancels the selection (rather than switching tabs)
  // while the sheet is open.
  useEffect(() => {
    const active = items.length > 0 && !sharing;
    if (!active) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onCancel();
      return true;
    });
    return () => sub.remove();
  }, [items.length, sharing, onCancel]);

  if (items.length === 0 || sharing) return null;

  const label = selectionRangeLabel(items, headerPrefix);
  const selectedIds = new Set(items.map((i) => i.entityId));
  const savedForSelection = verses.filter((v) => selectedIds.has(v.entity_id));
  // Collapse group rows into one entry, standalone rows stay individual.
  const savedEntries: { key: string; rows: SavedVerse[] }[] = [];
  const groupSlot: Record<string, number> = {};
  for (const v of savedForSelection) {
    if (v.group_id == null) {
      savedEntries.push({ key: v.id, rows: [v] });
    } else if (groupSlot[v.group_id] === undefined) {
      groupSlot[v.group_id] = savedEntries.length;
      savedEntries.push({ key: v.group_id, rows: [v] });
    } else {
      savedEntries[groupSlot[v.group_id]].rows.push(v);
    }
  }

  const groupVerses = () =>
    items.map((i) => ({ entity_id: i.entityId, reference: i.reference, verse_text: i.text }));

  const applyHighlight = async (color: string) => {
    try {
      if (items.length === 1) {
        const i = items[0];
        await toggleHighlight(i.entityId, i.reference, i.text, color);
      } else {
        await createGroup(groupVerses(), { highlight_color: color });
      }
    } catch {
      Alert.alert(t('bookmarks.highlightError'));
    }
  };

  const applyNote = async () => {
    try {
      if (items.length === 1) {
        const i = items[0];
        await updateNote(i.entityId, i.reference, i.text, noteText);
      } else {
        await createGroup(groupVerses(), { note: noteText });
      }
      setNoteMode(false);
      setNoteText('');
    } catch {
      Alert.alert(t('bookmarks.noteError'));
    }
  };

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Animated.View
        style={[StyleSheet.absoluteFill, { backgroundColor: '#000' }, scrimStyle]}
        pointerEvents={expanded ? 'auto' : 'none'}
        onTouchEnd={expanded ? () => snapTo(false) : undefined}
      />

      <Animated.View
        style={[
          {
            position: 'absolute',
            overflow: 'hidden',
            backgroundColor: c.sheet,
            borderTopLeftRadius: 30,
            borderTopRightRadius: 30,
            borderWidth: 1,
            borderColor: c.border,
          },
          panelStyle,
        ]}
      >
        <GestureHandlerRootView style={{ flex: 1 }}>
          <GestureDetector gesture={pan}>
            <View flex={1} pt={12} px={14} gap={10}>
              <XStack items="center" pl={6} gap={12}>
                <Text color={c.text} fontSize={20} fontWeight="700" flex={1} numberOfLines={1}>
                  {label}
                </Text>
                <View px={6}>
                  <TextLink label={t('common.cancel')} onPress={onCancel} />
                </View>
              </XStack>

              {/* Highlight: colours speak for themselves. */}
              <XStack justify="space-between" items="center" px={16} height={68} rounded={22} bg={c.bgElevated}>
                {HIGHLIGHT_COLORS.map((hc) => (
                  <View
                    key={hc}
                    role="button"
                    width={44}
                    height={44}
                    rounded={22}
                    style={{ backgroundColor: hc }}
                    onPress={() => applyHighlight(hc)}
                    pressStyle={{ opacity: 0.7 }}
                  />
                ))}
              </XStack>

              <XStack gap={8}>
                <View flex={1}>
                  <PillButton
                    soft
                    icon="note-text-outline"
                    label={t('bookmarks.note')}
                    onPress={() => {
                      setNoteText('');
                      setNoteMode(true);
                    }}
                  />
                </View>
                <View flex={1}>
                  <PillButton
                    soft
                    icon="share-variant-outline"
                    label={t('bookmarks.share')}
                    onPress={() => {
                      // Set before navigating so the reader's blur handler
                      // doesn't clear the selection out from under the page.
                      setSharing(true);
                      navigationRef.navigate('Share');
                    }}
                  />
                </View>
              </XStack>

              {!expanded ? (
                <TextLink
                  quiet
                  label={t('bookmarks.seeRelated')}
                  onPress={() => {
                    setTab('related');
                    snapTo(true);
                  }}
                />
              ) : (
                <YStack flex={1}>
                  <XStack px={6} gap={24}>
                    {(['saved', 'related'] as const).map((k) => (
                      <YStack
                        key={k}
                        role="tab"
                        aria-selected={tab === k}
                        height={44}
                        justify="flex-end"
                        gap={7}
                        onPress={() => setTab(k)}
                      >
                        <Text color={tab === k ? c.text : c.muted} fontSize={16} fontWeight={tab === k ? '700' : '600'}>
                          {k === 'saved' ? t('bookmarks.title') : t('bookmarks.related')}
                        </Text>
                        <View height={3} rounded={2} bg={tab === k ? c.accent : 'transparent'} />
                      </YStack>
                    ))}
                  </XStack>
                  <ScrollView contentContainerStyle={{ paddingTop: 12, paddingBottom: insets.bottom + 24 }}>
                    {tab === 'related' ? (
                      related === null ? (
                        <Spinner mt="$6" color={c.accent} />
                      ) : related.length === 0 ? (
                        <Text color={c.muted} fontSize={16} text="center" mt="$6">
                          {t('bookmarks.relatedEmpty')}
                        </Text>
                      ) : (
                        <Card>
                          {related.map((n, i) => (
                            <ListRow
                              key={`${n.relation}-${n.id}`}
                              first={i === 0}
                              title={n.label}
                              icon={KIND_ICON[n.kind] ?? 'link-variant'}
                              left={
                                n.kind === 'Saint' && n.image_url ? (
                                  <Image
                                    source={{ uri: n.image_url }}
                                    style={{ width: 36, height: 36, borderRadius: 18 }}
                                  />
                                ) : undefined
                              }
                              right={isTappable(n.kind) ? <Chevron /> : undefined}
                              onPress={isTappable(n.kind) ? () => openNeighbor(n) : undefined}
                            />
                          ))}
                        </Card>
                      )
                    ) : savedEntries.length === 0 ? (
                      <Text color={c.muted} fontSize={16} lineHeight={23} text="center" mt="$6">
                        {t('bookmarks.empty')}
                      </Text>
                    ) : (
                      <Card>
                        {savedEntries.map((e, i) => (
                          <SavedRow key={e.key} rows={e.rows} first={i === 0} />
                        ))}
                      </Card>
                    )}
                  </ScrollView>
                </YStack>
              )}
            </View>
          </GestureDetector>
        </GestureHandlerRootView>
      </Animated.View>

      {/* The note opens at the top of the screen, clear of the keyboard. */}
      <Modal
        visible={noteMode}
        transparent
        statusBarTranslucent
        animationType="fade"
        onRequestClose={() => setNoteMode(false)}
        // autoFocus does not raise the keyboard inside an Android modal.
        onShow={() => noteInput.current?.focus()}
      >
        <View flex={1} bg={c.scrim} px={8} pt={insets.top + 16} onPress={() => setNoteMode(false)}>
          <YStack
            bg={c.sheet}
            rounded={30}
            borderWidth={1}
            borderColor={c.border}
            p={16}
            gap={14}
            onPress={(e) => e.stopPropagation()}
          >
            <XStack items="center">
              <Text flex={1} color={c.text} fontSize={20} fontWeight="700">
                {t('bookmarks.note')}
              </Text>
              <IconButton icon="close" tone="raised" onPress={() => setNoteMode(false)} />
            </XStack>
            <Text color={c.muted} fontFamily={serif} fontSize={17} lineHeight={25} numberOfLines={4}>
              {items.map((i) => i.text).join(' ')}
            </Text>
            <TextInput
              ref={noteInput}
              value={noteText}
              onChangeText={setNoteText}
              accessibilityLabel={t('bookmarks.note')}
              placeholder={t(items.length > 1 ? 'bookmarks.noteForSelectedPlaceholder' : 'bookmarks.notePlaceholder')}
              placeholderTextColor={c.muted}
              selectionColor={c.accent}
              multiline
              style={{
                color: c.text,
                backgroundColor: c.bgElevated,
                borderRadius: 18,
                borderWidth: 1,
                borderColor: c.accent,
                paddingHorizontal: 18,
                paddingVertical: 14,
                fontFamily: FONT.body,
                fontSize: 17,
                lineHeight: 25,
                height: 150,
                textAlignVertical: 'top',
              }}
            />
            <PillButton label={t('bookmarks.saveNote')} onPress={applyNote} />
          </YStack>
        </View>
      </Modal>
    </View>
  );
}

function SavedRow({ rows, first }: { rows: SavedVerse[]; first: boolean }) {
  const c = useAppTheme();
  const isGroup = rows.length > 1;
  const color = rows.find((r) => r.highlight_color)?.highlight_color ?? null;
  const note = rows.find((r) => r.note)?.note ?? null;
  const label = isGroup ? groupLabel(rows) : rows[0].reference || rows[0].entity_id;
  return (
    <YStack px={18} py={14} gap={6} borderTopWidth={first ? 0 : 1} borderTopColor={c.border}>
      <XStack items="center" gap={10}>
        {color && <View width={12} height={12} rounded={6} style={{ backgroundColor: color }} />}
        <Text color={c.muted} fontSize={15} fontWeight="600" flex={1} numberOfLines={1}>
          {label}
        </Text>
      </XStack>
      <Text color={c.text} fontFamily={serif} fontSize={17} lineHeight={25} numberOfLines={3}>
        {verseProse(rows.map((r) => r.verse_text).join(' '))}
      </Text>
      {note && (
        <XStack gap={8} items="center">
          <Icon name="note-text-outline" size={16} color={c.muted} />
          <Text color={c.muted} fontSize={15} flex={1} numberOfLines={2}>
            {note}
          </Text>
        </XStack>
      )}
    </YStack>
  );
}
