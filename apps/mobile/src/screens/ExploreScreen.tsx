import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image } from 'react-native';

import { View, XStack, YStack } from '@/components/box';
import { fetchSaints } from '@/api/client';
import { DayScreen } from '@/components/DayScreen';
import { Card, Chevron, Text } from '@/components/ui';
import type { ExploreStackParamList } from '@/navigation/RootTabs';
import { useAppTheme } from '@/store/themeStore';

type Props = NativeStackScreenProps<ExploreStackParamList, 'ExploreHome'>;

const PORTRAITS = 5;

export function ExploreScreen({ navigation }: Props) {
  const c = useAppTheme();
  const { t } = useTranslation();
  const [portraits, setPortraits] = useState<string[]>([]);

  useEffect(() => {
    fetchSaints({ limit: 20 })
      .then((r) => setPortraits(r.saints.flatMap((s) => s.image_url ?? []).slice(0, PORTRAITS)))
      .catch(() => {});
  }, []);

  return (
    <DayScreen title={t('explore.title')}>
      <Card
        role="button"
        mx="$4"
        p={18}
        gap={16}
        onPress={() => navigation.navigate('SaintsIndex')}
        pressStyle={{ opacity: 0.75 }}
      >
        {portraits.length > 0 && (
          <XStack>
            {portraits.map((uri, i) => (
              <View key={uri} ml={i === 0 ? 0 : -12} rounded={34} borderWidth={3} borderColor={c.bgElevated}>
                <Image source={{ uri }} style={{ width: 62, height: 62, borderRadius: 31 }} />
              </View>
            ))}
          </XStack>
        )}
        <XStack items="center">
          <YStack flex={1} gap={2}>
            <Text color={c.text} fontSize={20} fontWeight="700">
              {t('saints.title')}
            </Text>
            <Text color={c.muted} fontSize={15}>
              {t('saints.exploreCardBody')}
            </Text>
          </YStack>
          <Chevron />
        </XStack>
      </Card>
    </DayScreen>
  );
}
