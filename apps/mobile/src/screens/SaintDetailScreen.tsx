import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { LinearGradient } from 'expo-linear-gradient';
import { useIsFocused } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, ScrollView, StyleSheet, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Spinner, View, YStack } from 'tamagui';

import { fetchSaint } from '@/api/client';
import { HeaderShade } from '@/components/DayScreen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Card, IconButton, ListRow, SectionLabel, Text } from '@/components/ui';
import { capitalize } from '@/lib/text';
import { useTabBarSpace } from '@/navigation/tabs';
import { useLanguageStore } from '@/store/languageStore';
import { useAppTheme } from '@/store/themeStore';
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
  const space = useTabBarSpace();
  const c = useAppTheme();
  const { t } = useTranslation();
  const language = useLanguageStore((s) => s.language);
  const { width } = useWindowDimensions();
  const focused = useIsFocused();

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
            <Text color={c.muted} fontSize={16} text="center">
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
  const heroH = Math.min(Math.round(width * 1.14), 480);
  const light = c.mode === 'light';

  const nameplate = (
    <YStack px={18} gap={4}>
      <Text color={c.text} fontSize={30} lineHeight={35} fontWeight="800" letterSpacing={-0.5}>
        {saint.name}
      </Text>
      {!!office && (
        <Text color={c.accent} fontSize={16} fontWeight="700">
          {capitalize(office)}
        </Text>
      )}
      {!!dates && (
        <Text color={c.muted} fontSize={16}>
          {dates}
        </Text>
      )}
    </YStack>
  );

  return (
    <View flex={1} bg={c.bg}>
      {focused && <StatusBar style="light" />}
      <ScrollView contentContainerStyle={{ paddingBottom: space, gap: 24 }} showsVerticalScrollIndicator={false}>
        {/* On dark surfaces the portrait bleeds into the page, with the name laid
            over the fade; on light ones it stays crisp and the name goes below. */}
        <YStack gap={18}>
          <View
            width={width}
            height={heroH}
            justify="flex-end"
            overflow="hidden"
            borderBottomLeftRadius={light ? 28 : 0}
            borderBottomRightRadius={light ? 28 : 0}
          >
            {saint.image_url && !imgFailed ? (
              <Image
                source={{ uri: saint.image_url }}
                style={StyleSheet.absoluteFill}
                resizeMode="cover"
                onError={() => setImgFailed(true)}
              />
            ) : (
              <View style={StyleSheet.absoluteFill} bg={c.raised} items="center" justify="center">
                <MaterialCommunityIcons name="account" size={96} color={c.muted} />
              </View>
            )}
            <HeaderShade />
            {!light && (
              <>
                <LinearGradient
                  colors={[`${c.bg}00`, `${c.bg}e0`, c.bg]}
                  locations={[0.45, 0.8, 1]}
                  style={StyleSheet.absoluteFill}
                />
                {nameplate}
              </>
            )}
          </View>
          {light && nameplate}
        </YStack>

        {saint.works.length > 0 && (
          <YStack px="$4" gap={10}>
            <SectionLabel>{t('saints.works')}</SectionLabel>
            <Card>
              {saint.works.map((w, i) => (
                <ListRow key={w.id} first={i === 0} icon="book-open-outline" title={w.title} />
              ))}
            </Card>
          </YStack>
        )}
      </ScrollView>

      <View position="absolute" t={insets.top + 16} l={16}>
        <IconButton icon="chevron-left" tone="glass" testID="screen-back" onPress={() => navigation.goBack()} />
      </View>
    </View>
  );
}
