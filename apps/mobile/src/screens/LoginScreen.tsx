import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { YStack } from 'tamagui';

import {
  confirmVerifyCode,
  forgotPassword,
  login,
  register,
  requestVerifyCode,
  resetPassword,
} from '@/api/client';
import { Phoenix, type PhoenixPose } from '@/components/Phoenix';
import { Field, PillButton, Text, TextLink } from '@/components/ui';
import { useKeyboardInset } from '@/lib/useKeyboardInset';
import { useAppTheme } from '@/store/themeStore';
import { FONT } from '@/theme/colors';

type Mode = 'login' | 'register' | 'verify' | 'forgot' | 'reset';

const POSES: Record<Mode, PhoenixPose> = {
  login: 'hello',
  register: 'rest',
  verify: 'talk',
  forgot: 'rest',
  reset: 'read',
};

function errorMessage(e: unknown, fallback: string): string {
  return (e as { response?: { data?: { error?: string } } })?.response?.data?.error ?? fallback;
}

export function LoginScreen() {
  const { t } = useTranslation();
  const c = useAppTheme();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardInset();
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const withLoading = async (fn: () => Promise<void>) => {
    setLoading(true);
    setError(null);
    try {
      await fn();
    } finally {
      setLoading(false);
    }
  };

  const submitLoginOrRegister = () =>
    withLoading(async () => {
      try {
        if (mode === 'register') {
          await register(email.trim(), password);
          setMode('verify');
        } else {
          await login(email.trim(), password);
          // Success: authStore now holds the session and App.tsx re-renders.
        }
      } catch (e: unknown) {
        const status = (e as { response?: { status?: number } })?.response?.status;
        if (mode === 'login' && status === 403) {
          setMode('verify');
          setError(t('login.emailNotVerified'));
          return;
        }
        setError(errorMessage(e, t('login.connectionFailed')));
      }
    });

  const submitVerify = () =>
    withLoading(async () => {
      try {
        await confirmVerifyCode(email.trim(), code.trim());
        // Success: authStore now holds the session and App.tsx re-renders.
      } catch {
        setError(t('login.invalidCode'));
      }
    });

  const resend = () =>
    withLoading(async () => {
      try {
        await requestVerifyCode(email.trim());
      } catch (e: unknown) {
        setError(errorMessage(e, t('login.connectionFailed')));
      }
    });

  const submitForgot = () =>
    withLoading(async () => {
      try {
        await forgotPassword(email.trim());
        setMode('reset');
      } catch (e: unknown) {
        setError(errorMessage(e, t('login.connectionFailed')));
      }
    });

  const submitReset = () =>
    withLoading(async () => {
      try {
        await resetPassword(email.trim(), code.trim(), newPassword);
        setMode('login');
        setPassword('');
        setCode('');
        setNewPassword('');
      } catch {
        setError(t('login.invalidCode'));
      }
    });

  const signing = mode === 'login' || mode === 'register';

  const heading = {
    verify: [t('login.verifyTitle'), t('login.verifySubtitle')],
    forgot: [t('login.forgotTitle'), t('login.forgotSubtitle')],
    reset: [t('login.forgotTitle'), t('login.resetSubtitle')],
  };

  const submit = {
    login: { label: t('login.signIn'), run: submitLoginOrRegister },
    register: { label: t('login.createAccount'), run: submitLoginOrRegister },
    verify: { label: t('login.confirmCode'), run: submitVerify },
    forgot: { label: t('login.sendResetCode'), run: submitForgot },
    reset: { label: t('login.resetPassword'), run: submitReset },
  }[mode];

  const emailField = (testID: string) => (
    <Field
      testID={testID}
      label={t('login.email')}
      autoCapitalize="none"
      autoComplete="email"
      keyboardType="email-address"
      value={email}
      onChangeText={setEmail}
    />
  );

  const codeField = (testID: string) => (
    <Field
      testID={testID}
      label={t('login.codePlaceholder')}
      keyboardType="number-pad"
      maxLength={6}
      value={code}
      onChangeText={setCode}
      style={{ fontFamily: FONT.bold, fontSize: 24, letterSpacing: 12, borderColor: c.accent }}
    />
  );

  return (
    <YStack flex={1} bg={c.bg} pb={keyboard}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: 'center',
          gap: 28,
          paddingHorizontal: 24,
          paddingTop: insets.top + 24,
          paddingBottom: insets.bottom + 24,
        }}
      >
        <YStack items="center" gap={6}>
          <Phoenix pose={POSES[mode]} size={signing ? 170 : 140} />
          <Text color={c.text} fontSize={40} lineHeight={46} fontWeight="700" letterSpacing={-1.2} mt={8}>
            {t('common.appName')}
          </Text>
          <Text color={c.muted} fontSize={16} text="center">
            {t('common.tagline')}
          </Text>
        </YStack>

        <YStack gap={16}>
          {!signing && (
            <YStack gap={5}>
              <Text color={c.text} fontSize={22} lineHeight={27} fontWeight="700">
                {heading[mode][0]}
              </Text>
              <Text color={c.muted} fontSize={16} lineHeight={22}>
                {heading[mode][1]}
              </Text>
            </YStack>
          )}

          {signing && (
            <>
              {emailField('login-email')}
              <Field
                testID="login-password"
                label={t('login.password')}
                secureTextEntry
                value={password}
                onChangeText={setPassword}
              />
            </>
          )}
          {mode === 'verify' && codeField('verify-code')}
          {mode === 'forgot' && emailField('forgot-email')}
          {mode === 'reset' && (
            <>
              {codeField('reset-code')}
              <Field
                testID="reset-new-password"
                label={t('login.newPassword')}
                secureTextEntry
                value={newPassword}
                onChangeText={setNewPassword}
              />
            </>
          )}

          {error && (
            <Text color={c.error} fontSize={15} text="center">
              {error}
            </Text>
          )}

          <PillButton testID="login-submit" label={submit.label} onPress={submit.run} busy={loading} />

          <YStack>
            {signing ? (
              <>
                <TextLink
                  label={mode === 'register' ? t('login.haveAccount') : t('login.noAccount')}
                  onPress={() => setMode(mode === 'register' ? 'login' : 'register')}
                />
                {mode === 'login' && (
                  <TextLink quiet label={t('login.forgotPassword')} onPress={() => setMode('forgot')} />
                )}
              </>
            ) : (
              <>
                {mode === 'verify' && (
                  <TextLink label={t('login.resendCode')} onPress={() => !loading && resend()} />
                )}
                <TextLink quiet label={t('login.backToLogin')} onPress={() => setMode('login')} />
              </>
            )}
          </YStack>
        </YStack>
      </ScrollView>
    </YStack>
  );
}
