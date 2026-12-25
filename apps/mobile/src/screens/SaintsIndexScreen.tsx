import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Image, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Spinner, View, XStack, YStack } from '@/components/box';
import { Icon } from '@/components/Icon';
import { fetchSaints } from '@/api/client';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Chevron, Chip, IconButton, SearchBox, Text } from '@/components/ui';
import { formatDate } from '@saecula/shared/src/lib/dates';
import { capitalize } from '@saecula/shared/src/lib/text';
import type { ExploreStackParamList } from '@/navigation/RootTabs';
import { useTabBarSpace } from '@/navigation/tabs';
import { useLanguageStore } from '@/store/languageStore';
import { useAppTheme } from '@/store/themeStore';
import type { SaintListItem, SaintSort } from '@/types/api';

type Props = NativeStackScreenProps<ExploreStackParamList, 'SaintsIndex'>;

const LOCALES: Record<string, string> = { en: 'en-US', es: 'es-ES', la: 'la' };
const PAGE_SIZE = 20;

export function SaintsIndexScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const space = useTabBarSpace();
  const c = useAppTheme();
  const { t } = useTranslation();
  const language = useLanguageStore((s) => s.language);

  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [month, setMonth] = useState(0); // 0 = all
  const [sort, setSort] = useState<SaintSort>('name');

  const [items, setItems] = useState<SaintListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [status, setStatus] = useState<'loading' | 'ok' | 'error'>('loading');
  const [loadingMore, setLoadingMore] = useState(false);
  const [failed, setFailed] = useState<Record<string, boolean>>({});
  const reqId = useRef(0);

  // Debounce the search box so a request fires on pause, not per keystroke.
  useEffect(() => {
    const h = setTimeout(() => setDebounced(query.trim()), 300);
    return () => clearTimeout(h);
  }, [query]);

  // Reset + load the first page whenever the query, filter, sort or language change.
  useEffect(() => {
    const id = ++reqId.current;
    setStatus('loading');
    fetchSaints({ q: debounced, month, sort, limit: PAGE_SIZE, offset: 0 })
      .then((res) => {
        if (id !== reqId.current) return;
        setItems(res.saints);
        setTotal(res.total);
        setStatus('ok');
      })
      .catch(() => {
        if (id !== reqId.current) return;
        setStatus('error');
      });
  }, [debounced, month, sort, language]);

  const loadMore = useCallback(() => {
    if (loadingMore || status !== 'ok' || items.length >= total) return;
    const id = reqId.current;
    setLoadingMore(true);
    fetchSaints({ q: debounced, month, sort, limit: PAGE_SIZE, offset: items.length })
      .then((res) => {
        if (id !== reqId.current) return;
        setItems((prev) => [...prev, ...res.saints]);
        setTotal(res.total);
      })
      .finally(() => {
        if (id === reqId.current) setLoadingMore(false);
      });
  }, [loadingMore, status, items.length, total, debounced, month, sort]);

  const monthLabels = useMemo(() => {
    const loc = LOCALES[language] ?? 'en-US';
    return Array.from({ length: 12 }, (_, m) => {
      let label: string;
      try {
        label = formatDate(new Date(2021, m, 1), loc, { month: 'short' }).replace('.', '');
      } catch {
        label = String(m + 1);
      }
      return capitalize(label);
    });
  }, [language]);

  const renderItem = useCallback(
    ({ item: s }: { item: SaintListItem }) => {
      const subtitle =
        s.role === 'father' ? t('saints.roleFather') : s.title || t('saints.roleSaint');
      return (
        <XStack
          role="button"
          items="center"
          gap={14}
          p={12}
          pr={16}
          mb={8}
          rounded={22}
          bg={c.bgElevated}
          onPress={() => navigation.navigate('SaintDetail', { key: s.id })}
          pressStyle={{ opacity: 0.75 }}
        >
          {s.image_url && !failed[s.id] ? (
            <Image
              source={{ uri: s.image_url }}
              style={{ width: 58, height: 58, borderRadius: 29 }}
              onError={() => setFailed((f) => ({ ...f, [s.id]: true }))}
            />
          ) : (
            <View width={58} height={58} rounded={29} bg={c.raised} items="center" justify="center">
              <Icon name="account" size={30} color={c.muted} />
            </View>
          )}
          <YStack flex={1} gap={2}>
            <Text color={c.text} fontSize={17} fontWeight="700" numberOfLines={1}>
              {s.name}
            </Text>
            {!!subtitle && (
              <Text color={c.muted} fontSize={14} numberOfLines={1}>
                {capitalize(subtitle)}
              </Text>
            )}
          </YStack>
          <Chevron />
        </XStack>
      );
    },
    [c, failed, navigation, t],
  );

  return (
    <View flex={1} bg={c.bg} pt={insets.top + 8}>
      <ScreenHeader
        title={t('saints.title')}
        onBack={() => navigation.goBack()}
        right={
          <IconButton
            icon={sort === 'name' ? 'sort-alphabetical-ascending' : 'calendar-month-outline'}
            onPress={() => setSort((s) => (s === 'name' ? 'feast' : 'name'))}
          />
        }
      />

      <View px="$4" pt={6}>
        <SearchBox
          value={query}
          onChangeText={setQuery}
          placeholder={t('saints.searchPlaceholder')}
          right={
            query.length > 0 && (
              <Icon name="close-circle" size={20} color={c.muted} onPress={() => setQuery('')} />
            )
          }
        />
      </View>

      {/* Month filter chips (ignored while searching) */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 12, gap: 8 }}
        style={{ flexGrow: 0, flexShrink: 0, opacity: debounced ? 0.4 : 1 }}
      >
        {[t('saints.monthAll'), ...monthLabels].map((label, i) => (
          <Chip key={i} label={label} selected={month === i} onPress={() => setMonth(i)} />
        ))}
      </ScrollView>

      {status === 'loading' && (
        <View flex={1} items="center" justify="center">
          <Spinner color={c.accent} />
        </View>
      )}
      {status === 'error' && (
        <View flex={1} items="center" justify="center" px="$8">
          <Text color={c.muted} text="center">
            {t('saints.loadError')}
          </Text>
        </View>
      )}
      {status === 'ok' && (
        <FlatList
          style={{ flex: 1 }}
          data={items}
          keyExtractor={(s) => s.id}
          renderItem={renderItem}
          contentContainerStyle={{ padding: 16, paddingTop: 4, paddingBottom: space }}
          onEndReached={loadMore}
          onEndReachedThreshold={0.5}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <Text color={c.muted} text="center" mt="$6">
              {t('saints.noResults')}
            </Text>
          }
          ListFooterComponent={
            loadingMore ? (
              <View py="$4" items="center">
                <Spinner color={c.accent} />
              </View>
            ) : null
          }
        />
      )}
    </View>
  );
}
