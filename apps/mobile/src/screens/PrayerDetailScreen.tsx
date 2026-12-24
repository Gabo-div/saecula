import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { View } from '@/components/box';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Segmented, Text } from '@/components/ui';
import { PRAYERS, type PrayerLang } from '@saecula/contracts/src/prayers';
import type { PrayersStackParamList } from '@/navigation/RootTabs';
import { useTabBarSpace } from '@/navigation/tabs';
import { useLanguageStore } from '@/store/languageStore';
import { useAppTheme } from '@/store/themeStore';
import { serif } from '@/theme/colors';

type Props = NativeStackScreenProps<PrayersStackParamList, 'PrayerDetail'>;

const LANGS: PrayerLang[] = ['en', 'es', 'la'];
const LANG_LABELS: Record<PrayerLang, string> = { en: 'English', es: 'Español', la: 'Latina' };

export function PrayerDetailScreen({ navigation, route }: Props) {
  const insets = useSafeAreaInsets();
  const space = useTabBarSpace();
  const c = useAppTheme();
  const { t } = useTranslation();
  const appLang = useLanguageStore((s) => s.language);
  const headerLang: PrayerLang = LANGS.includes(appLang as PrayerLang)
    ? (appLang as PrayerLang)
    : 'en';
  const prayer = PRAYERS.find((p) => p.id === route.params.prayerId);

  const [lang, setLang] = useState<PrayerLang>(headerLang);

  if (!prayer) {
    return (
      <View flex={1} bg={c.bg} pt={insets.top + 8}>
        <ScreenHeader title={t('home.prayers')} onBack={() => navigation.goBack()} />
      </View>
    );
  }

  return (
    <View flex={1} bg={c.bg} pt={insets.top + 8}>
      <ScreenHeader title={prayer.title[lang]} onBack={() => navigation.goBack()} />
      <View px="$4" py="$2">
        <Segmented
          options={LANGS.map((l) => ({ value: l, label: LANG_LABELS[l] }))}
          value={lang}
          onChange={setLang}
        />
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: space }}>
        <Text color={c.text} fontFamily={serif} fontSize={19} lineHeight={31}>
          {prayer.text[lang]}
        </Text>
      </ScrollView>
    </View>
  );
}
