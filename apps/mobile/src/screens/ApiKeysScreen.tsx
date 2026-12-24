import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as Clipboard from 'expo-clipboard';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Spinner, View, YStack } from '@/components/box';
import { createApiKey, fetchApiKeys, revokeApiKey } from '@/api/client';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Card, Field, IconButton, PillButton, Text } from '@/components/ui';
import type { ProfileStackParamList } from '@/navigation/RootTabs';
import { useTabBarSpace } from '@/navigation/tabs';
import { useAppTheme } from '@/store/themeStore';
import { mono } from '@/theme/colors';
import type { ApiKey, CreatedApiKey } from '@/types/api';

type Props = NativeStackScreenProps<ProfileStackParamList, 'ApiKeys'>;

export function ApiKeysScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const space = useTabBarSpace();
  const c = useAppTheme();
  const { t } = useTranslation();

  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  const [creating, setCreating] = useState(false);
  // The plaintext secret, held only until the user dismisses it — the backend
  // cannot return it again.
  const [fresh, setFresh] = useState<CreatedApiKey | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    fetchApiKeys()
      .then((r) => {
        setKeys(r.keys);
        setError(null);
      })
      .catch(() => setError(t('apiKeys.loadError')))
      .finally(() => setLoading(false));
  }, [t]);

  useFocusEffect(load);

  const create = async () => {
    const trimmed = name.trim();
    if (!trimmed || creating) return;
    setCreating(true);
    try {
      const created = await createApiKey(trimmed);
      setFresh(created);
      setCopied(false);
      setName('');
      setNaming(false);
      load();
    } catch (e) {
      const status = (e as { response?: { status?: number } }).response?.status;
      setError(status === 409 ? t('apiKeys.tooMany') : t('apiKeys.createError'));
    } finally {
      setCreating(false);
    }
  };

  const copy = async () => {
    if (!fresh) return;
    await Clipboard.setStringAsync(fresh.key);
    setCopied(true);
  };

  const revoke = (key: ApiKey) => {
    Alert.alert(key.name, t('apiKeys.revokeConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('apiKeys.revoke'),
        style: 'destructive',
        onPress: () => {
          setKeys((prev) => prev.filter((k) => k.id !== key.id));
          void revokeApiKey(key.id).catch(() => {
            setError(t('apiKeys.revokeError'));
            load();
          });
        },
      },
    ]);
  };

  return (
    <View flex={1} bg={c.bg} pt={insets.top + 8}>
      <ScreenHeader title={t('apiKeys.title')} onBack={() => navigation.goBack()} backTestID="apikeys-back" />

      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, paddingBottom: space, gap: 16 }}
      >
        <Text color={c.muted} fontSize={16} lineHeight={23}>
          {t('apiKeys.subtitle')}
        </Text>

        {error ? (
          <Text color={c.error} fontSize={15}>
            {error}
          </Text>
        ) : null}

        {fresh ? (
          <Card p={18} gap={12} borderWidth={1} borderColor={c.accent} testID="apikeys-fresh">
            <Text color={c.text} fontSize={15} lineHeight={21}>
              {t('apiKeys.copyOnce')}
            </Text>
            <Text color={c.text} fontSize={14} fontFamily={mono} selectable>
              {fresh.key}
            </Text>
            <PillButton label={copied ? t('apiKeys.copied') : t('apiKeys.copy')} icon="content-copy" onPress={copy} />
            <PillButton soft label={t('apiKeys.done')} onPress={() => setFresh(null)} />
          </Card>
        ) : null}

        {naming ? (
          <YStack gap={12}>
            <Field
              testID="apikeys-name"
              label={t('apiKeys.namePlaceholder')}
              value={name}
              onChangeText={setName}
              maxLength={64}
              autoFocus
              onSubmitEditing={() => void create()}
            />
            <PillButton label={t('apiKeys.create')} busy={creating} onPress={() => void create()} />
          </YStack>
        ) : (
          <PillButton testID="apikeys-new" icon="plus" label={t('apiKeys.newKey')} onPress={() => setNaming(true)} />
        )}

        {loading ? (
          <Spinner color={c.accent} />
        ) : keys.length === 0 ? (
          <Text color={c.muted} fontSize={16}>
            {t('apiKeys.empty')}
          </Text>
        ) : (
          keys.map((k) => (
            <Card key={k.id} flexDirection="row" items="center" pl={18} pr={8} py={14}>
              <YStack flex={1} gap={3}>
                <Text color={c.text} fontSize={17} fontWeight="700">
                  {k.name}
                </Text>
                <Text color={c.muted} fontSize={14} fontFamily={mono}>
                  {k.prefix}…
                </Text>
                <Text color={c.muted} fontSize={14}>
                  {k.total_calls} {t('apiKeys.calls')}
                  {k.total_errors > 0 ? `, ${k.total_errors} ${t('apiKeys.errors')}` : ''}
                </Text>
              </YStack>
              <IconButton icon="trash-can-outline" tone="plain" color={c.muted} onPress={() => revoke(k)} />
            </Card>
          ))
        )}
      </ScrollView>
    </View>
  );
}
