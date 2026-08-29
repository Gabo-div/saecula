import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, ScrollView, StyleSheet, useWindowDimensions } from 'react-native';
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
  const { width } = useWindowDimensions();

  const [saint, setSaint] = useState<SaintDetail | null>(null);
  const [status, setStatus] = useState<'loading' | 'ok' | 'notfound' | 'error'>('loading');
  const [imgFailed, setImgFailed] = useState(false);

  const load = useCallback(async () => {
    setStatus('loading');
    setImgFailed(false);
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

  if (status !== 'ok' || !saint) {
    return (
      <View flex={1} bg={c.bg} pt={insets.top + 8}>
        <ScreenHeader title={t('saints.title')} onBack={() => navigation.goBack()} />
        <View flex={1} items="center" justify="center" px="$8">
          {status === 'loading' ? (
            <Spinner color={c.accent} />
          ) : (
            <Text color={c.muted} text="center">
              {t(status === 'notfound' ? 'saints.noDetail' : 'saints.loadError')}
            </Text>
          )}
        </View>
      </View>
    );
  }

  const dates = lifespan(saint.born, saint.died);
  const office =
    saint.title || (saint.role === 'father' ? t('saints.roleFather') : t('saints.roleSaint'));
  const heroH = Math.min(Math.round(width * 1.08), 460);

  return (
    <View flex={1} bg={c.bg}>
      <ScrollView contentContainerStyle={{ paddingBottom: 44 }} showsVerticalScrollIndicator={false}>
        {/* Hero: the portrait bleeding into the page, name laid over the fade. */}
        <View width={width} height={heroH}>
          {saint.image_url && !imgFailed ? (
            <Image
              source={{ uri: saint.image_url }}
              style={StyleSheet.absoluteFillObject}
              resizeMode="cover"
              onError={() => setImgFailed(true)}
            />
          ) : (
            <View style={StyleSheet.absoluteFillObject} bg={c.chip} items="center" justify="center">
              <MaterialCommunityIcons name="account" size={96} color={c.accentDim} />
            </View>
          )}
          <LinearGradient colors={c.overlay} locations={[0, 0.55, 1]} style={StyleSheet.absoluteFillObject} />
          <YStack position="absolute" b={0} l={0} r={0} px="$5" pb="$5" gap="$2">
            <Text color={c.strong} fontFamily={serif} fontSize={28} lineHeight={32}>
              {saint.name}
            </Text>
            {!!office && (
              <Text color={c.accent} fontSize={12} letterSpacing={1} textTransform="uppercase">
                {office}
              </Text>
            )}
            {!!dates && (
              <Text color={c.muted} fontSize={13}>
                {dates}
              </Text>
            )}
          </YStack>
        </View>

        {/* Works */}
        {saint.works.length > 0 && (
          <YStack px="$5" pt="$6" gap="$1">
            <XStack items="center" gap="$3" mb="$2">
              <View flex={1} height={1} bg={c.border} />
              <Text color={c.accent} fontFamily={serif} fontSize={12} letterSpacing={2} textTransform="uppercase">
                {t('saints.works')}
              </Text>
              <View flex={1} height={1} bg={c.border} />
            </XStack>
            {saint.works.map((w, i) => (
              <XStack
                key={w.id}
                items="center"
                gap="$3"
                py="$3"
                borderBottomWidth={i === saint.works.length - 1 ? 0 : 1}
                borderColor={c.border}
              >
                <MaterialCommunityIcons name="book-open-page-variant-outline" size={20} color={c.accentDim} />
                <Text flex={1} color={c.text} fontFamily={serif} fontSize={16} lineHeight={21}>
                  {w.title}
                </Text>
              </XStack>
            ))}
          </YStack>
        )}
      </ScrollView>

      {/* Floating back button over the hero. */}
      <View position="absolute" t={insets.top + 8} l={12}>
        <View
          width={40}
          height={40}
          rounded={20}
          bg={c.chip}
          items="center"
          justify="center"
          onPress={() => navigation.goBack()}
          pressStyle={{ opacity: 0.7 }}
        >
          <MaterialCommunityIcons name="chevron-left" size={26} color={c.strong} />
        </View>
      </View>
    </View>
  );
}
