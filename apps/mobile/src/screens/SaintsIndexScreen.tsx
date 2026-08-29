import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, ScrollView, TextInput } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Spinner, Text, View, XStack, YStack } from 'tamagui';

import { fetchSaints } from '@/api/client';
import { ScreenHeader } from '@/components/ScreenHeader';
import type { ExploreStackParamList } from '@/navigation/RootTabs';
import { useLanguageStore } from '@/store/languageStore';
import { useAppTheme } from '@/store/themeStore';
import { serif } from '@/theme/colors';
import type { SaintListItem } from '@/types/api';

type Props = NativeStackScreenProps<ExploreStackParamList, 'SaintsIndex'>;

const LOCALES: Record<string, string> = { en: 'en-US', es: 'es-ES', la: 'la' };

// Accent- and case-insensitive fold so "agustin" matches "Agustín".
const DIACRITICS = /[̀-ͯ]/g;
function fold(s: string): string {
  return s.normalize('NFD').replace(DIACRITICS, '').toLowerCase();
}

export function SaintsIndexScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const c = useAppTheme();
  const { t } = useTranslation();
  const language = useLanguageStore((s) => s.language);

  const [saints, setSaints] = useState<SaintListItem[] | null>(null);
  const [error, setError] = useState(false);
  const [failed, setFailed] = useState<Record<string, boolean>>({});
  const [query, setQuery] = useState('');
  const [month, setMonth] = useState(0); // 0 = all

  const load = useCallback(async () => {
    setError(false);
    try {
      const { saints } = await fetchSaints();
      setSaints([...saints].sort((a, b) => a.name.localeCompare(b.name)));
    } catch {
      setError(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, language]);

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

  const filtered = useMemo(() => {
    const q = fold(query.trim());
    // A search spans every saint; the month chip only narrows when not searching.
    if (q) return (saints ?? []).filter((s) => fold(s.name).includes(q));
    return (saints ?? []).filter((s) => month === 0 || s.feast_month === month);
  }, [saints, query, month]);

  return (
    <View flex={1} bg={c.bg} pt={insets.top + 8}>
      <ScreenHeader title={t('saints.title')} onBack={() => navigation.goBack()} />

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
          <MaterialCommunityIcons
            name="close-circle"
            size={18}
            color={c.muted}
            onPress={() => setQuery('')}
          />
        )}
      </XStack>

      {/* Month filter chips */}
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

      {!saints && !error && (
        <View flex={1} items="center" justify="center">
          <Spinner color={c.accent} />
        </View>
      )}
      {error && (
        <View flex={1} items="center" justify="center" px="$8">
          <Text color={c.muted} text="center">
            {t('saints.loadError')}
          </Text>
        </View>
      )}
      {saints && (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: 16, paddingTop: 4, paddingBottom: 40, gap: 8 }}
        >
          {filtered.length === 0 && (
            <Text color={c.muted} text="center" mt="$6">
              {t('saints.noResults')}
            </Text>
          )}
          {filtered.map((s) => {
            const subtitle = s.role === 'father' ? t('saints.roleFather') : s.title;
            return (
              <XStack
                key={s.id}
                items="center"
                gap="$3"
                p="$3"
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
                    style={{
                      width: 60,
                      height: 60,
                      borderRadius: 30,
                      borderWidth: 1,
                      borderColor: c.border,
                    }}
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
                  <Text
                    color={c.strong}
                    fontFamily={serif}
                    fontSize={16}
                    numberOfLines={1}
                    ellipsizeMode="tail"
                  >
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
          })}
        </ScrollView>
      )}
    </View>
  );
}
