import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { Platform, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { View, YStack } from '@/components/box';
import { ScreenHeader } from '@/components/ScreenHeader';
import { PhoenixAvatar } from '@/components/Phoenix';
import { Card, Chevron, IconButton, ListRow, SectionLabel, Text } from '@/components/ui';
import { openPlayStore, openPrivacyPolicy } from '@/lib/links';
import { signOut } from '@/lib/session';
import type { ProfileStackParamList } from '@/navigation/RootTabs';
import { useTabBarSpace } from '@/navigation/tabs';
import { useAuthStore } from '@/store/authStore';
import { useAppTheme } from '@/store/themeStore';

type Props = NativeStackScreenProps<ProfileStackParamList, 'ProfileHome'>;

export function ProfileScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const space = useTabBarSpace();
  const c = useAppTheme();
  const { t, i18n } = useTranslation();
  const user = useAuthStore((s) => s.user);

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
          <SectionLabel>{t('profile.help')}</SectionLabel>
          <Card>
            <ListRow
              first
              icon="message-text-outline"
              testID="profile-feedback"
              title={t('feedback.title')}
              right={<Chevron />}
              onPress={() => navigation.navigate('Feedback')}
            />
            {Platform.OS === 'android' && (
              <ListRow icon="star-outline" title={t('profile.rate')} onPress={openPlayStore} />
            )}
            <ListRow
              icon="shield-lock-outline"
              title={t('profile.privacy')}
              onPress={() => openPrivacyPolicy(i18n.language)}
            />
          </Card>
          <Card>
            <ListRow first danger icon="logout" title={t('profile.signOut')} onPress={() => void signOut()} />
            <ListRow
              danger
              icon="account-remove-outline"
              testID="profile-delete"
              title={t('deleteAccount.title')}
              right={<Chevron />}
              onPress={() => navigation.navigate('DeleteAccount')}
            />
          </Card>
        </YStack>
      </ScrollView>
    </View>
  );
}
