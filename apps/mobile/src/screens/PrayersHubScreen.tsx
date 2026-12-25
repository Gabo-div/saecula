import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { LinearGradient } from 'expo-linear-gradient';
import { useTranslation } from 'react-i18next';
import { Image, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { View, XStack, YStack } from '@/components/box';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Card, Chevron, SectionLabel, Text } from '@/components/ui';
import { GUIDED } from '@saecula/shared/src/data/guided';
import { PRAYERS, type PrayerLang } from '@saecula/contracts/src/prayers';
import type { PrayersStackParamList } from '@/navigation/RootTabs';
import { useTabBarSpace } from '@/navigation/tabs';
import { useLanguageStore } from '@/store/languageStore';
import { useAppTheme } from '@/store/themeStore';

type Props = NativeStackScreenProps<PrayersStackParamList, 'PrayersHome'>;

const LANGS: PrayerLang[] = ['en', 'es', 'la'];

/* eslint-disable @typescript-eslint/no-require-imports -- no *.jpg module typings in this project */
// Public domain: Sassoferrato, Leonardo, Velázquez, Raphael, Rembrandt and Caravaggio.
const ART: Record<string, number> = {
  rosary: require('../../assets/prayers/rosary.jpg'),
  angelus: require('../../assets/prayers/angelus.jpg'),
  stations: require('../../assets/prayers/stations.jpg'),
  'divine-mercy': require('../../assets/prayers/divine-mercy.jpg'),
  confession: require('../../assets/prayers/confession.jpg'),
  communion: require('../../assets/prayers/communion.jpg'),
};
/* eslint-enable @typescript-eslint/no-require-imports */

function pick(rec: Record<PrayerLang, string>, lang: PrayerLang): string {
  return rec[lang] ?? rec.la ?? rec.en;
}

export function PrayersHubScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const space = useTabBarSpace();
  const c = useAppTheme();
  const { t } = useTranslation();
  const language = useLanguageStore((s) => s.language);
  const lang: PrayerLang = LANGS.includes(language as PrayerLang)
    ? (language as PrayerLang)
    : 'en';

  return (
    <View flex={1} bg={c.bg} pt={insets.top + 8}>
      <ScreenHeader title={t('home.prayers')} onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 24, paddingBottom: space }}>
        <YStack gap={10}>
          <SectionLabel>{t('prayers.guided')}</SectionLabel>
          <XStack flexWrap="wrap" gap={10}>
            {GUIDED.map((g) => (
              <View
                key={g.id}
                role="button"
                flex={1}
                minW="45%"
                height={172}
                rounded={22}
                overflow="hidden"
                justify="flex-end"
                bg={c.raised}
                onPress={() => navigation.navigate('GuidedPrayer', { guidedId: g.id })}
                pressStyle={{ opacity: 0.85 }}
              >
                <Image source={ART[g.id]} style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]} />
                <LinearGradient
                  colors={['rgba(14,15,18,0)', 'rgba(14,15,18,0.72)', 'rgba(14,15,18,0.95)']}
                  locations={[0.15, 0.6, 1]}
                  style={StyleSheet.absoluteFill}
                />
                <YStack p={14} gap={2}>
                  <Text color="#ffffff" fontSize={17} lineHeight={21} fontWeight="700">
                    {pick(g.title, lang)}
                  </Text>
                  <Text color="#ffffff" fontSize={13} lineHeight={17} opacity={0.9}>
                    {pick(g.subtitle, lang)}
                  </Text>
                </YStack>
              </View>
            ))}
          </XStack>
        </YStack>

        <YStack gap={10}>
          <SectionLabel>{t('prayers.individual')}</SectionLabel>
          <Card>
            {PRAYERS.map((p, i) => (
              <XStack
                key={p.id}
                role="button"
                items="center"
                gap={12}
                px={18}
                py={12}
                minH={64}
                borderTopWidth={i === 0 ? 0 : 1}
                borderTopColor={c.border}
                onPress={() => navigation.navigate('PrayerDetail', { prayerId: p.id })}
                pressStyle={{ opacity: 0.7 }}
              >
                <YStack flex={1} gap={2}>
                  <Text color={c.text} fontSize={17} fontWeight="600">
                    {pick(p.title, lang)}
                  </Text>
                  {lang !== 'la' && (
                    <Text color={c.muted} fontSize={14} fontStyle="italic">
                      {p.title.la}
                    </Text>
                  )}
                </YStack>
                <Chevron />
              </XStack>
            ))}
          </Card>
        </YStack>
      </ScrollView>
    </View>
  );
}
