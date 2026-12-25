import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as Notifications from 'expo-notifications';
import { useTranslation } from 'react-i18next';
import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { View, YStack } from '@/components/box';
import { unregisterDeviceToken } from '@/api/client';
import { ScreenHeader } from '@/components/ScreenHeader';
import { PhoenixAvatar } from '@/components/Phoenix';
import { Card, Chevron, IconButton, ListRow, SectionLabel, Text } from '@/components/ui';
import { getExpoPushToken } from '@/lib/notifications';
import type { ProfileStackParamList } from '@/navigation/RootTabs';
import { useTabBarSpace } from '@/navigation/tabs';
import { useAuthStore } from '@/store/authStore';
import { useAppTheme } from '@/store/themeStore';

type Props = NativeStackScreenProps<ProfileStackParamList, 'ProfileHome'>;

export function ProfileScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const space = useTabBarSpace();
  const c = useAppTheme();
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);

  const signOut = async () => {
    const token = await getExpoPushToken();
    if (token) {
      try {
        await unregisterDeviceToken(token);
      } catch {
        // best-effort; a stale token just stops being useful, not harmful
      }
    }
    try {
      await Notifications.cancelAllScheduledNotificationsAsync();
    } catch {
      // best-effort; a shared device's next user would otherwise inherit
      // the previous user's scheduled reminders
    }
    logout();
  };

  return (
    <View flex={1} bg={c.bg} pt={insets.top + 8}>
      <ScreenHeader
        title={t('profile.title')}
        onBack={() => navigation.goBack()}
        right={
          <IconButton
            icon="tune-variant"
            testID="profile-settings"
            onPress={() => navigation.navigate('Settings')}
          />
        }
      />

      <ScrollView contentContainerStyle={{ paddingBottom: space }}>
        <YStack items="center" pt="$5" pb="$6" gap="$3">
          <PhoenixAvatar size={112} />
          <Text color={c.text} fontSize={18} fontWeight="700">
            {user?.email ?? ''}
          </Text>
        </YStack>

        <YStack px="$4" gap={10}>
          <SectionLabel>{t('profile.account')}</SectionLabel>
          <Card>
            <ListRow
              first
              icon="bookmark-outline"
              title={t('bookmarks.title')}
              right={<Chevron />}
              onPress={() => navigation.navigate('SavedVerses')}
            />
            <ListRow
              icon="key-outline"
              title={t('apiKeys.title')}
              subtitle={t('apiKeys.advanced')}
              right={<Chevron />}
              onPress={() => navigation.navigate('ApiKeys')}
            />
            <ListRow
              icon="tune-variant"
              title={t('settings.title')}
              right={<Chevron />}
              onPress={() => navigation.navigate('Settings')}
            />
          </Card>
          <Card>
            <ListRow first danger icon="logout" title={t('profile.signOut')} onPress={signOut} />
          </Card>
        </YStack>
      </ScrollView>
    </View>
  );
}
