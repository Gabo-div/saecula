import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, ScrollView } from 'react-native';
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

export function SaintsIndexScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const c = useAppTheme();
  const { t } = useTranslation();
  const language = useLanguageStore((s) => s.language);

  const [saints, setSaints] = useState<SaintListItem[] | null>(null);
  const [error, setError] = useState(false);
  const [failed, setFailed] = useState<Record<string, boolean>>({});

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

  return (
    <View flex={1} bg={c.bg} pt={insets.top + 8}>
      <ScreenHeader title={t('saints.title')} onBack={() => navigation.goBack()} />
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
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 8 }}>
          {saints.map((s) => (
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
                  style={{ width: 48, height: 48, borderRadius: 24 }}
                  onError={(e) => {
                    console.warn('[saint image failed]', s.image_url, e.nativeEvent?.error);
                    setFailed((f) => ({ ...f, [s.id]: true }));
                  }}
                />
              ) : (
                <View width={48} height={48} rounded={24} bg={c.chip} items="center" justify="center">
                  <MaterialCommunityIcons name="account" size={24} color={c.accentDim} />
                </View>
              )}
              <YStack flex={1} gap="$1">
                <Text color={c.strong} fontFamily={serif} fontSize={16}>
                  {s.name}
                </Text>
                {(s.role === 'father' ? t('saints.roleFather') : s.title) ? (
                  <Text color={c.muted} fontSize={11} textTransform="uppercase" letterSpacing={0.5}>
                    {s.role === 'father' ? t('saints.roleFather') : s.title}
                  </Text>
                ) : null}
              </YStack>
              <MaterialCommunityIcons name="chevron-right" size={20} color={c.muted} />
            </XStack>
          ))}
        </ScrollView>
      )}
    </View>
  );
}
