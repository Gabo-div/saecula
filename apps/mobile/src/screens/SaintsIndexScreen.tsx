import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Image, ScrollView, TextInput } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Spinner, Text, View, XStack, YStack } from 'tamagui';

import { fetchSaints } from '@/api/client';
import { ScreenHeader } from '@/components/ScreenHeader';
import type { ExploreStackParamList } from '@/navigation/RootTabs';
import { useLanguageStore } from '@/store/languageStore';
import { useAppTheme } from '@/store/themeStore';
import { serif } from '@/theme/colors';
import type { SaintListItem, SaintSort } from '@/types/api';

type Props = NativeStackScreenProps<ExploreStackParamList, 'SaintsIndex'>;

const LOCALES: Record<string, string> = { en: 'en-US', es: 'es-ES', la: 'la' };
const PAGE_SIZE = 20;

export function SaintsIndexScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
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
        label = new Date(2021, m, 1).toLocaleDateString(loc, { month: 'short' }).replace('.', '');
      } catch {
        label = String(m + 1);
      }
      return label.charAt(0).toUpperCase() + label.slice(1);
    });
  }, [language]);

  const renderItem = useCallback(
    ({ item: s }: { item: SaintListItem }) => {
      const subtitle =
        s.role === 'father' ? t('saints.roleFather') : s.title || t('saints.roleSaint');
      return (
        <XStack
          items="center"
          gap="$3"
          p="$3"
          mb="$2"
          rounded="$8"
          bg={c.bgElevated}
          borderWidth={1}
          borderColor={c.border}
          onPress={() => navigation.navigate('SaintDetail', { key: s.id })}
          pressStyle={{ opacity: 0.75 }}
        >
          {s.image_url && !failed[s.id] ? (
            <Image
              source={{ uri: s.image_url }}
              style={{ width: 60, height: 60, borderRadius: 30, borderWidth: 1, borderColor: c.border }}
              onError={() => setFailed((f) => ({ ...f, [s.id]: true }))}
            />
          ) : (
            <View
              width={60}
              height={60}
              rounded={30}
              bg={c.chip}
              borderWidth={1}
              borderColor={c.border}
              items="center"
              justify="center"
            >
              <MaterialCommunityIcons name="account" size={30} color={c.accentDim} />
            </View>
          )}
          <YStack flex={1} gap="$1">
            <Text color={c.strong} fontFamily={serif} fontSize={16} numberOfLines={1} ellipsizeMode="tail">
              {s.name}
            </Text>
            {!!subtitle && (
              <Text
                color={c.muted}
                fontSize={11}
                textTransform="uppercase"
                letterSpacing={0.5}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {subtitle}
              </Text>
            )}
          </YStack>
          <MaterialCommunityIcons name="chevron-right" size={20} color={c.muted} />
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
          <View
            width={44}
            height={44}
            rounded={22}
            bg={c.bgElevated}
            borderWidth={1}
            borderColor={c.border}
            items="center"
            justify="center"
            onPress={() => setSort((s) => (s === 'name' ? 'feast' : 'name'))}
            pressStyle={{ opacity: 0.7 }}
          >
            <MaterialCommunityIcons
              name={sort === 'name' ? 'sort-alphabetical-ascending' : 'calendar-month-outline'}
              size={22}
              color={c.accent}
            />
          </View>
        }
      />

      {/* Search */}
      <XStack
        mx="$4"
        mt="$2"
        items="center"
        gap="$2"
        px="$3"
        height={42}
        rounded="$10"
        bg={c.bgElevated}
        borderWidth={1}
        borderColor={c.border}
      >
        <MaterialCommunityIcons name="magnify" size={20} color={c.muted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('saints.searchPlaceholder')}
          placeholderTextColor={c.muted}
          returnKeyType="search"
          style={{ flex: 1, color: c.strong, fontSize: 15, paddingVertical: 0 }}
        />
        {query.length > 0 && (
          <MaterialCommunityIcons name="close-circle" size={18} color={c.muted} onPress={() => setQuery('')} />
        )}
      </XStack>

      {/* Month filter chips (ignored while searching) */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 12, gap: 8 }}
        style={{ flexGrow: 0, flexShrink: 0 }}
      >
        {[t('saints.monthAll'), ...monthLabels].map((label, i) => {
          const selected = month === i;
          return (
            <View
              key={i}
              px="$3"
              height={32}
              rounded="$10"
              items="center"
              justify="center"
              opacity={debounced ? 0.4 : 1}
              bg={selected ? c.accent : c.bgElevated}
              borderWidth={1}
              borderColor={selected ? c.accent : c.border}
              onPress={() => setMonth(i)}
              pressStyle={{ opacity: 0.7 }}
            >
              <Text color={selected ? c.onCard : c.muted} fontSize={13}>
                {label}
              </Text>
            </View>
          );
        })}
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
          contentContainerStyle={{ padding: 16, paddingTop: 4, paddingBottom: 40 }}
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
