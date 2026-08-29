import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Spinner, Text, View, XStack, YStack } from 'tamagui';

import { fetchSaint } from '@/api/client';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useLanguageStore } from '@/store/languageStore';
import { useAppTheme } from '@/store/themeStore';
import { serif } from '@/theme/colors';
import type { SaintDetail } from '@/types/api';

// Registered in both the Explore and Calendar stacks, so the props are kept
// structural — only goBack and the { key } param are needed.
type Props = {
  navigation: { goBack: () => void };
  route: { params: { key: string } };
};

function lifespan(born?: number, died?: number): string {
  const fmt = (y: number) => (y < 0 ? `${-y} BC` : `${y}`);
  if (born && died) return `${fmt(born)} – ${fmt(died)}`;
  if (born) return fmt(born);
  if (died) return fmt(died);
  return '';
}

export function SaintDetailScreen({ navigation, route }: Props) {
  const insets = useSafeAreaInsets();
  const c = useAppTheme();
  const { t } = useTranslation();
  const language = useLanguageStore((s) => s.language);

  const [saint, setSaint] = useState<SaintDetail | null>(null);
  const [status, setStatus] = useState<'loading' | 'ok' | 'notfound' | 'error'>('loading');
  const [imgFailed, setImgFailed] = useState(false);

  const load = useCallback(async () => {
    setStatus('loading');
    try {
      setSaint(await fetchSaint(route.params.key));
      setStatus('ok');
    } catch (e) {
      const code = (e as { response?: { status?: number } })?.response?.status;
      setStatus(code === 404 ? 'notfound' : 'error');
    }
  }, [route.params.key]);

  useEffect(() => {
    void load();
  }, [load, language]);

  const dates = saint ? lifespan(saint.born, saint.died) : '';

  return (
    <View flex={1} bg={c.bg} pt={insets.top + 8}>
      <ScreenHeader title={saint?.name ?? t('saints.title')} onBack={() => navigation.goBack()} />

      {status === 'loading' && (
        <View flex={1} items="center" justify="center">
          <Spinner color={c.accent} />
        </View>
      )}

      {(status === 'notfound' || status === 'error') && (
        <View flex={1} items="center" justify="center" px="$8">
          <Text color={c.muted} text="center">
            {t(status === 'notfound' ? 'saints.noDetail' : 'saints.loadError')}
          </Text>
        </View>
      )}

      {status === 'ok' && saint && (
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
          <YStack items="center" gap="$3" mb="$5">
            {saint.image_url && !imgFailed ? (
              <Image
                source={{ uri: saint.image_url }}
                style={{ width: 160, height: 160, borderRadius: 12 }}
                resizeMode="cover"
                onError={(e) => {
                  console.warn('[saint image failed]', saint.image_url, e.nativeEvent?.error);
                  setImgFailed(true);
                }}
              />
            ) : (
              <View width={160} height={160} rounded={12} bg={c.chip} items="center" justify="center">
                <MaterialCommunityIcons name="account" size={72} color={c.accentDim} />
              </View>
            )}
            <Text color={c.strong} fontFamily={serif} fontSize={22} text="center">
              {saint.name}
            </Text>
            {!!saint.title && (
              <Text color={c.muted} fontSize={12} text="center" textTransform="uppercase" letterSpacing={0.6}>
                {saint.title}
              </Text>
            )}
            {!!dates && (
              <Text color={c.muted} fontSize={14}>
                {dates}
              </Text>
            )}
            {saint.role === 'father' && (
              <View px="$3" py="$1" rounded="$10" bg={c.chip}>
                <Text color={c.accent} fontSize={11} textTransform="uppercase" letterSpacing={0.5}>
                  {t('saints.roleFather')}
                </Text>
              </View>
            )}
          </YStack>

          {saint.works.length > 0 && (
            <YStack gap="$2">
              <Text color={c.strong} fontFamily={serif} fontSize={17} mb="$1">
                {t('saints.works')}
              </Text>
              {saint.works.map((w) => (
                <XStack
                  key={w.id}
                  items="center"
                  gap="$3"
                  p="$3"
                  rounded="$8"
                  bg={c.bgElevated}
                  borderWidth={1}
                  borderColor={c.border}
                >
                  <MaterialCommunityIcons name="book-open-variant" size={20} color={c.accent} />
                  <Text flex={1} color={c.strong} fontSize={15}>
                    {w.title}
                  </Text>
                </XStack>
              ))}
            </YStack>
          )}
        </ScrollView>
      )}
    </View>
  );
}
