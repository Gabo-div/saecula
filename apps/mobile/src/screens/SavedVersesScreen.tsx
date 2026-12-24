import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Spinner, View, XStack, YStack } from 'tamagui';

import { ScreenHeader } from '@/components/ScreenHeader';
import { Phoenix } from '@/components/Phoenix';
import { Card, Chip, IconButton, Text, type IconName } from '@/components/ui';
import { groupLabel, parseEntity } from '@/lib/verseRange';
import { verseProse } from '@/lib/verseText';
import { navigationRef } from '@/navigation/ref';
import type { ProfileStackParamList } from '@/navigation/RootTabs';
import { useTabBarSpace } from '@/navigation/tabs';
import { useBookmarksStore } from '@/store/bookmarksStore';
import { useCatechismStore } from '@/store/catechismStore';
import { useReaderStore } from '@/store/readerStore';
import { useAppTheme } from '@/store/themeStore';
import { serif } from '@/theme/colors';
import type { SavedVerse } from '@/types/api';

// Open a saved verse/paragraph in its reader.
function openBookmark(entityId: string) {
  const p = parseEntity(entityId);
  if (p.kind === 'catechism') {
    useCatechismStore.getState().focus(p.number);
    navigationRef.navigate('Catechism');
  } else {
    useReaderStore.getState().setLocation(p.book, p.chapter, p.number);
    navigationRef.navigate('Bible');
  }
}

type Filter = 'all' | 'highlighted' | 'notes';

type Props = NativeStackScreenProps<ProfileStackParamList, 'SavedVerses'>;

export function SavedVersesScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const space = useTabBarSpace();
  const c = useAppTheme();
  const { t } = useTranslation();
  const { verses, loading, load, remove, deleteGroup } = useBookmarksStore();

  const [filter, setFilter] = useState<Filter>('all');

  useEffect(() => {
    void load();
  }, [load]);

  // Collapse group rows (same group_id) into one entry; standalone rows
  // (group_id null) stay individual. Order follows the server's created_at DESC.
  const items = groupItems(
    verses.filter((v) => filter === 'all' || (filter === 'highlighted' ? v.highlight_color : v.note)),
  );

  const filters: { key: Filter; label: string; icon?: IconName }[] = [
    { key: 'all', label: t('bookmarks.all'), icon: 'bookmark-outline' },
    { key: 'highlighted', label: t('bookmarks.highlighted') },
    { key: 'notes', label: t('bookmarks.withNotes'), icon: 'note-text-outline' },
  ];

  return (
    <View flex={1} bg={c.bg} pt={insets.top + 8}>
      <ScreenHeader
        title={t('bookmarks.title')}
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 8, gap: 8 }}
        style={{ flexGrow: 0, flexShrink: 0 }}
      >
        {filters.map((f) => (
          <Chip
            key={f.key}
            label={f.label}
            icon={f.icon}
            selected={filter === f.key}
            onPress={() => setFilter(f.key)}
          />
        ))}
      </ScrollView>

      {loading && verses.length === 0 ? (
        <YStack flex={1} items="center" justify="center">
          <Spinner size="large" color={c.accent} />
        </YStack>
      ) : items.length === 0 ? (
        <YStack flex={1} items="center" justify="center" px="$8" gap="$4">
          <Phoenix pose="read" size={170} />
          <Text color={c.muted} text="center" fontSize={16} lineHeight={23}>
            {t('bookmarks.empty')}
          </Text>
        </YStack>
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 6, paddingBottom: space, gap: 10 }}
          refreshControl={
            <RefreshControl refreshing={loading} onRefresh={load} tintColor={c.accent} />
          }
        >
          {items.map((item) =>
            item.kind === 'single' ? (
              <SavedCard
                key={item.verse.id}
                label={item.verse.reference || item.verse.entity_id}
                rows={[item.verse]}
                onDelete={() => remove(item.verse.entity_id)}
              />
            ) : (
              <SavedCard
                key={item.groupId}
                label={groupLabel(item.rows)}
                rows={item.rows}
                onDelete={() => deleteGroup(item.groupId)}
              />
            ),
          )}
        </ScrollView>
      )}
    </View>
  );
}

function SavedCard({
  label,
  rows,
  onDelete,
}: {
  label: string;
  rows: SavedVerse[];
  onDelete: () => void;
}) {
  const c = useAppTheme();
  const color = rows.find((r) => r.highlight_color)?.highlight_color;
  const note = rows.find((r) => r.note)?.note;

  return (
    <Card pl={18} pr={8} pt={6} pb={16} gap={4}>
      <XStack items="center" gap={10}>
        {color && <View width={12} height={12} rounded={6} style={{ backgroundColor: color }} />}
        <Text color={c.muted} fontSize={15} fontWeight="600" flex={1} numberOfLines={1}>
          {label}
        </Text>
        <IconButton icon="trash-can-outline" tone="plain" color={c.muted} onPress={onDelete} />
      </XStack>
      <YStack pr={10} gap={8}>
        {rows.map((r) => (
          <Text
            key={r.id}
            color={c.text}
            fontFamily={serif}
            fontSize={18}
            lineHeight={27}
            numberOfLines={4}
            onPress={() => openBookmark(r.entity_id)}
          >
            {verseProse(r.verse_text)}
          </Text>
        ))}
        {note && (
          <XStack gap={8} items="center">
            <MaterialCommunityIcons name="note-text-outline" size={16} color={c.muted} />
            <Text color={c.muted} fontSize={15} flex={1} numberOfLines={3}>
              {note}
            </Text>
          </XStack>
        )}
      </YStack>
    </Card>
  );
}

type SavedItem =
  | { kind: 'single'; verse: SavedVerse }
  | { kind: 'group'; groupId: string; rows: SavedVerse[] };

// groupItems collapses rows sharing a group_id into one entry, preserving the
// server's created_at DESC order (first time a group_id appears fixes its slot).
function groupItems(verses: SavedVerse[]): SavedItem[] {
  const items: SavedItem[] = [];
  const at: Record<string, number> = {};
  for (const v of verses) {
    if (v.group_id == null) {
      items.push({ kind: 'single', verse: v });
      continue;
    }
    const i = at[v.group_id];
    if (i === undefined) {
      at[v.group_id] = items.length;
      items.push({ kind: 'group', groupId: v.group_id, rows: [v] });
    } else {
      (items[i] as { rows: SavedVerse[] }).rows.push(v);
    }
  }
  return items;
}
