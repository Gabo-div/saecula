import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { signInErrorKey } from '@saecula/shared/src/lib/signInError';
import { View, YStack } from '@/components/box';
import {
  confirmVerifyCode,
  forgotPassword,
  login,
  loginWithGoogle,
  register,
  requestVerifyCode,
  resetPassword,
} from '@/api/client';
import { FireHero, PANEL_RADIUS } from '@/components/FireHero';
import { GoogleButton } from '@/components/GoogleButton';
import { Phoenix, type PhoenixPose } from '@/components/Phoenix';
import { Field, PillButton, Text, TextLink } from '@/components/ui';
import { askGoogle, googleEnabled } from '@/lib/google';
import { openPrivacyPolicy } from '@/lib/links';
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

const statusOf = (e: unknown) => (e as { response?: { status?: number } })?.response?.status;

export function LoginScreen({ start = 'login' }: { start?: 'login' | 'register' }) {
  const { t, i18n } = useTranslation();
  const c = useAppTheme();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardInset();
  const [mode, setMode] = useState<Mode>(start);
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
        if (mode === 'login' && statusOf(e) === 403) {
          setMode('verify');
          setError(t('login.emailNotVerified'));
          return;
        }
        setError(t(signInErrorKey(statusOf(e))));
      }
    });

  const continueWithGoogle = () =>
    withLoading(async () => {
      try {
        const token = await askGoogle();
        if (token) await loginWithGoogle(token);
      } catch (e: unknown) {
        setError(t(statusOf(e) === 409 ? 'login.googleConflict' : 'login.googleFailed'));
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
        setError(t(signInErrorKey(statusOf(e))));
      }
    });

  const submitForgot = () =>
    withLoading(async () => {
      try {
        await forgotPassword(email.trim());
        setMode('reset');
      } catch (e: unknown) {
        setError(t(signInErrorKey(statusOf(e))));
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
      placeholder={t('login.emailExample')}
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
      placeholder="000000"
      keyboardType="number-pad"
      maxLength={6}
      value={code}
      onChangeText={setCode}
      style={{ fontFamily: FONT.bold, fontSize: 24, letterSpacing: 12, borderColor: c.accent }}
    />
  );

  return (
    <YStack flex={1} bg={c.bg} pb={keyboard}>
      <StatusBar style="light" />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        bounces={false}
        contentContainerStyle={{ flexGrow: 1 }}
      >
        <View flex={1} minH={200}>
          <FireHero>{(size) => <Phoenix pose={POSES[mode]} size={size} />}</FireHero>
        </View>

        <YStack
          mt={-PANEL_RADIUS}
          borderTopLeftRadius={PANEL_RADIUS}
          borderTopRightRadius={PANEL_RADIUS}
          bg={c.bg}
          px={24}
          pt={24}
          pb={insets.bottom + 16}
          gap={16}
        >
          {signing ? (
            <Text color={c.text} fontSize={38} lineHeight={44} fontWeight="800" letterSpacing={-1.2} text="center">
              {t('common.appName')}
            </Text>
          ) : (
            <YStack gap={5}>
              <Text color={c.text} fontSize={26} lineHeight={31} fontWeight="800" letterSpacing={-0.4} text="center">
                {heading[mode][0]}
              </Text>
              <Text color={c.muted} fontSize={16} lineHeight={22} text="center">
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
                placeholder={t(mode === 'login' ? 'login.yourPassword' : 'login.createPassword')}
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
                placeholder={t('login.createPassword')}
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
          {signing && googleEnabled && (
            <GoogleButton
              testID="login-google"
              label={t('login.google')}
              onPress={continueWithGoogle}
              busy={loading}
            />
          )}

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
                {mode === 'register' && (
                  <TextLink quiet label={t('profile.privacy')} onPress={() => openPrivacyPolicy(i18n.language)} />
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
