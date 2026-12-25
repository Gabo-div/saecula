import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { deleteAccount, fetchAccount, type AccountProof } from '@/api/client';
import { Spinner, View } from '@/components/box';
import { GoogleButton } from '@/components/GoogleButton';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Field, PillButton, Text, TextLink } from '@/components/ui';
import { askGoogle, googleEnabled } from '@/lib/google';
import { signOut } from '@/lib/session';
import type { ProfileStackParamList } from '@/navigation/RootTabs';
import { useTabBarSpace } from '@/navigation/tabs';
import { useAppTheme } from '@/store/themeStore';
import type { Account } from '@/types/api';

type Props = NativeStackScreenProps<ProfileStackParamList, 'DeleteAccount'>;

export function DeleteAccountScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const space = useTabBarSpace();
  const c = useAppTheme();
  const { t } = useTranslation();
  const [account, setAccount] = useState<Account | null>(null);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchAccount()
      .then(setAccount)
      .catch(() => setError(t('deleteAccount.error')));
  }, [t]);

  const remove = async (prove: () => Promise<AccountProof | null>, refused: string) => {
    setBusy(true);
    setError(null);
    try {
      const proof = await prove();
      if (!proof) return;
      await deleteAccount(proof);
      await signOut();
    } catch (e) {
      const status = (e as { response?: { status?: number } }).response?.status;
      setError(status === 403 ? refused : t('deleteAccount.error'));
    } finally {
      setBusy(false);
    }
  };

  const withPassword = () => remove(async () => ({ password }), t('deleteAccount.wrongPassword'));
  const withGoogle = () =>
    remove(async () => {
      const token = await askGoogle();
      return token ? { google_id_token: token } : null;
    }, t('deleteAccount.wrongGoogle'));

  return (
    <View flex={1} bg={c.bg} pt={insets.top + 8}>
      <ScreenHeader title={t('deleteAccount.title')} onBack={() => navigation.goBack()} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, paddingBottom: space, gap: 16 }}
      >
        <Text color={c.text} fontSize={17} lineHeight={25}>
          {t('deleteAccount.intro')}
        </Text>
        {!account && !error && <Spinner color={c.accent} />}
        {account?.has_password && (
          <>
            <Field
              testID="delete-password"
              label={t('deleteAccount.password')}
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />
            <PillButton
              testID="delete-confirm"
              label={t('deleteAccount.confirm')}
              busy={busy}
              onPress={() => password && void withPassword()}
            />
          </>
        )}
        {account?.has_google && googleEnabled && (
          <GoogleButton label={t('deleteAccount.withGoogle')} busy={busy} onPress={() => void withGoogle()} />
        )}
        {error && (
          <Text color={c.error} fontSize={15} text="center">
            {error}
          </Text>
        )}
        <TextLink quiet label={t('common.cancel')} onPress={() => navigation.goBack()} />
      </ScrollView>
    </View>
  );
}
