import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text, View, XStack, YStack } from 'tamagui';

import { ScreenHeader } from '@/components/ScreenHeader';
import type { ExploreStackParamList } from '@/navigation/RootTabs';
import { useAppTheme } from '@/store/themeStore';
import { serif } from '@/theme/colors';

type Props = NativeStackScreenProps<ExploreStackParamList, 'ExploreHome'>;

export function ExploreScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const c = useAppTheme();
  const { t } = useTranslation();

  return (
    <View flex={1} bg={c.bg} pt={insets.top + 8}>
      <ScreenHeader title={t('explore.title')} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        <XStack
          items="center"
          gap="$3"
          p="$4"
          rounded="$8"
          bg={c.bgElevated}
          borderWidth={1}
          borderColor={c.border}
          onPress={() => navigation.navigate('SaintsIndex')}
          pressStyle={{ opacity: 0.75 }}
        >
          <View width={44} height={44} rounded={22} bg={c.chip} items="center" justify="center">
            <MaterialCommunityIcons name="account-group-outline" size={22} color={c.accent} />
          </View>
          <YStack flex={1} gap="$1">
            <Text color={c.strong} fontFamily={serif} fontSize={17}>
              {t('saints.title')}
            </Text>
            <Text color={c.muted} fontSize={13}>
              {t('saints.exploreCardBody')}
            </Text>
          </YStack>
          <MaterialCommunityIcons name="chevron-right" size={22} color={c.muted} />
        </XStack>
      </ScrollView>
    </View>
  );
}
