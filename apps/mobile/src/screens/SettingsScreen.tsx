import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, ScrollView, Switch } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { View, XStack, YStack } from '@/components/box';
import { fetchTranslations } from '@/api/client';
import { ScreenHeader } from '@/components/ScreenHeader';
import { AccentSwatches, Card, Check, ListRow, SectionLabel, Segmented, Text } from '@/components/ui';
import { SUPPORTED_LANGUAGES } from '@/i18n';
import { ensureNotificationPermission, syncScheduledNotifications } from '@/lib/notifications';
import type { ProfileStackParamList } from '@/navigation/RootTabs';
import { useTabBarSpace } from '@/navigation/tabs';
import { useLanguageStore } from '@/store/languageStore';
import { useNotificationsStore } from '@/store/notificationsStore';
import type { NotificationType } from '@/store/notificationsStore';
import { useReaderStore } from '@/store/readerStore';
import { useAppTheme, useThemeStore } from '@/store/themeStore';
import type { AccentKey, ThemeMode } from '@/theme/colors';
import { ACCENT_KEYS, ACCENTS } from '@/theme/colors';
import type { Translation } from '@/types/api';

// Native language names never get translated — you should always be able
// to find your own language.
const LANGUAGE_NAMES: Record<string, string> = {
  en: 'English',
  es: 'Español',
  la: 'Latina',
};

type Props = NativeStackScreenProps<ProfileStackParamList, 'Settings'>;

export function SettingsScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const space = useTabBarSpace();
  const c = useAppTheme();
  const { t } = useTranslation();
  const language = useLanguageStore((s) => s.language);
  const setLanguage = useLanguageStore((s) => s.setLanguage);
  const translationId = useReaderStore((s) => s.translationId);
  const setTranslation = useReaderStore((s) => s.setTranslation);
  const mode = useThemeStore((s) => s.mode);
  const setMode = useThemeStore((s) => s.setMode);
  const accent = useThemeStore((s) => s.accent);
  const setAccent = useThemeStore((s) => s.setAccent);
  const streakReminder = useNotificationsStore((s) => s.streakReminder);
  const dailyVerse = useNotificationsStore((s) => s.dailyVerse);
  const prayerPrompt = useNotificationsStore((s) => s.prayerPrompt);
  const setTypePref = useNotificationsStore((s) => s.setTypePref);
  const setPermissionGranted = useNotificationsStore((s) => s.setPermissionGranted);

  const [translations, setTranslations] = useState<Translation[]>([]);
  const [permissionDenied, setPermissionDenied] = useState(false);

  const toggleType = async (type: NotificationType, enabled: boolean, defaultTime: string) => {
    if (enabled) {
      const granted = await ensureNotificationPermission();
      setPermissionGranted(granted);
      setPermissionDenied(!granted);
      if (!granted) return;
      setTypePref(type, { enabled: true, time: defaultTime });
    } else {
      setTypePref(type, { enabled: false });
    }
    void syncScheduledNotifications().catch(() => {});
  };

  useEffect(() => {
    void (async () => {
      try {
        setTranslations((await fetchTranslations()).translations);
      } catch {
        setTranslations([]);
      }
    })();
  }, []);

  const notifications = [
    { key: 'streakReminder' as const, label: t('settings.streakReminder'), pref: streakReminder, defaultTime: '20:00' },
    { key: 'dailyVerse' as const, label: t('settings.dailyVerse'), pref: dailyVerse, defaultTime: '08:00' },
    { key: 'prayerPrompt' as const, label: t('settings.prayerPrompt'), pref: prayerPrompt, defaultTime: '07:30' },
  ];

  return (
    <View flex={1} bg={c.bg} pt={insets.top + 8}>
      <ScreenHeader title={t('settings.title')} onBack={() => navigation.goBack()} backTestID="settings-back" />

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: space, gap: 24 }}>
        <YStack gap={10}>
          <SectionLabel>{t('settings.theme')}</SectionLabel>
          <Segmented<ThemeMode>
            options={(['dark', 'amoled', 'light'] as const).map((m) => ({ value: m, label: t(`settings.${m}`) }))}
            value={mode}
            onChange={setMode}
          />
        </YStack>

        <YStack gap={10}>
          <SectionLabel>{t('settings.accent')}</SectionLabel>
          <Card px={18} py={14}>
            <AccentSwatches
              colors={ACCENT_KEYS.map((key) => ({ key, color: ACCENTS[key].bright }))}
              value={accent}
              onChange={(key) => setAccent(key as AccentKey)}
            />
          </Card>
        </YStack>

        <YStack gap={10}>
          <SectionLabel>{t('settings.language')}</SectionLabel>
          <Segmented
            options={SUPPORTED_LANGUAGES.map((code) => ({ value: code, label: LANGUAGE_NAMES[code] ?? code }))}
            value={language}
            onChange={setLanguage}
          />
        </YStack>

        {/* App-wide Bible edition (readerStore.translationId → every ?translation=) */}
        <YStack gap={10}>
          <SectionLabel>{t('settings.translation')}</SectionLabel>
          <Card>
            <ListRow
              first
              title={t('settings.defaultTranslation')}
              active={translationId === ''}
              right={translationId === '' ? <Check /> : undefined}
              onPress={() => setTranslation('')}
            />
            {translations.map((tr) => (
              <ListRow
                key={`${tr.id}-${tr.language_code}`}
                title={tr.id.replace(/_/g, ' ').toUpperCase()}
                active={translationId === tr.id}
                right={
                  translationId === tr.id ? (
                    <Check />
                  ) : (
                    <Text color={c.muted} fontSize={14}>
                      {tr.language_code.toUpperCase()}
                    </Text>
                  )
                }
                onPress={() => setTranslation(tr.id)}
              />
            ))}
          </Card>
        </YStack>

        <YStack gap={10}>
          <SectionLabel>{t('settings.notifications')}</SectionLabel>
          <Card>
            {notifications.map(({ key, label, pref, defaultTime }, i) => (
              <ListRow
                key={key}
                first={i === 0}
                title={label}
                onPress={() => toggleType(key, !pref.enabled, defaultTime)}
                right={
                  <XStack items="center" gap={10}>
                    {pref.enabled && pref.time && (
                      <Text color={c.muted} fontSize={14}>
                        {pref.time}
                      </Text>
                    )}
                    <Switch
                      value={pref.enabled}
                      onValueChange={(on) => void toggleType(key, on, defaultTime)}
                      trackColor={{ false: c.raised, true: c.fill }}
                      thumbColor={pref.enabled ? c.onFill : c.muted}
                    />
                  </XStack>
                }
              />
            ))}
          </Card>
          {permissionDenied && (
            <View minH={44} justify="center" onPress={() => Linking.openSettings()} pressStyle={{ opacity: 0.7 }}>
              <Text color={c.muted} fontSize={14} textDecorationLine="underline">
                {t('settings.notificationsDenied')}
              </Text>
            </View>
          )}
        </YStack>
      </ScrollView>
    </View>
  );
}
