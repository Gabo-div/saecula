import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform } from 'react-native';
import { Button, Input, Spinner, Text, YStack } from 'tamagui';

import {
  confirmVerifyCode,
  forgotPassword,
  login,
  register,
  requestVerifyCode,
  resetPassword,
} from '@/api/client';
import { useAppTheme } from '@/store/themeStore';
import { serif } from '@/theme/colors';

type Mode = 'login' | 'register' | 'verify' | 'forgot' | 'reset';

function errorMessage(e: unknown, fallback: string): string {
  return (e as { response?: { data?: { error?: string } } })?.response?.data?.error ?? fallback;
}

export function LoginScreen() {
  const { t } = useTranslation();
  const c = useAppTheme();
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
      } catch (e: unknown) {
        setError(errorMessage(e, t('login.invalidCode')));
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
      } catch (e: unknown) {
        setError(errorMessage(e, t('login.invalidCode')));
      }
    });

  const inputProps = {
    placeholderTextColor: c.muted as never,
    size: '$4' as const,
    bg: c.bgElevated,
    borderColor: c.border,
    color: c.strong,
    focusStyle: { borderColor: c.accent },
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: c.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <YStack flex={1} justify="center" gap="$3" p="$5" bg={c.bg}>
        <Text self="center" color={c.accent} fontFamily={serif} fontSize={40} letterSpacing={6}>
          SAECULA
        </Text>
        <Text self="center" color={c.muted} mb="$4">
          {t('common.tagline')}
        </Text>

        {(mode === 'login' || mode === 'register') && (
          <>
            <Input
              testID="login-email"
              placeholder={t('login.email')}
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
              {...inputProps}
            />
            <Input
              testID="login-password"
              placeholder={t('login.password')}
              secureTextEntry
              value={password}
              onChangeText={setPassword}
              {...inputProps}
            />
          </>
        )}

        {mode === 'verify' && (
          <>
            <Text color={c.muted}>{t('login.verifyTitle')}</Text>
            <Text color={c.muted}>{t('login.verifySubtitle')}</Text>
            <Input
              testID="verify-code"
              placeholder={t('login.codePlaceholder')}
              keyboardType="number-pad"
              value={code}
              onChangeText={setCode}
              {...inputProps}
            />
          </>
        )}

        {mode === 'forgot' && (
          <>
            <Text color={c.muted}>{t('login.forgotTitle')}</Text>
            <Text color={c.muted}>{t('login.forgotSubtitle')}</Text>
            <Input
              testID="forgot-email"
              placeholder={t('login.email')}
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
              {...inputProps}
            />
          </>
        )}

        {mode === 'reset' && (
          <>
            <Text color={c.muted}>{t('login.resetSubtitle')}</Text>
            <Input
              testID="reset-code"
              placeholder={t('login.codePlaceholder')}
              keyboardType="number-pad"
              value={code}
              onChangeText={setCode}
              {...inputProps}
            />
            <Input
              testID="reset-new-password"
              placeholder={t('login.newPassword')}
              secureTextEntry
              value={newPassword}
              onChangeText={setNewPassword}
              {...inputProps}
            />
          </>
        )}

        {error && (
          <Text color={c.error} self="center">
            {error}
          </Text>
        )}

        <Button
          testID="login-submit"
          size="$4"
          bg={c.accent}
          color={c.bg}
          fontWeight="700"
          onPress={
            mode === 'login' || mode === 'register'
              ? submitLoginOrRegister
              : mode === 'verify'
                ? submitVerify
                : mode === 'forgot'
                  ? submitForgot
                  : submitReset
          }
          disabled={loading}
          icon={loading ? <Spinner color={c.bg} /> : undefined}
          pressStyle={{ bg: c.accentDim }}
        >
          {mode === 'register'
            ? t('login.createAccount')
            : mode === 'login'
              ? t('login.signIn')
              : mode === 'verify'
                ? t('login.confirmCode')
                : mode === 'forgot'
                  ? t('login.sendResetCode')
                  : t('login.resetPassword')}
        </Button>

        {mode === 'verify' && (
          <Button chromeless size="$3" onPress={resend} disabled={loading}>
            <Text color={c.muted}>{t('login.resendCode')}</Text>
          </Button>
        )}

        {(mode === 'login' || mode === 'register') && (
          <>
            <Button chromeless size="$3" onPress={() => setMode(mode === 'register' ? 'login' : 'register')}>
              <Text color={c.muted}>
                {mode === 'register' ? t('login.haveAccount') : t('login.noAccount')}
              </Text>
            </Button>
            {mode === 'login' && (
              <Button chromeless size="$3" onPress={() => setMode('forgot')}>
                <Text color={c.muted}>{t('login.forgotPassword')}</Text>
              </Button>
            )}
          </>
        )}

        {(mode === 'verify' || mode === 'forgot' || mode === 'reset') && (
          <Button chromeless size="$3" onPress={() => setMode('login')}>
            <Text color={c.muted}>{t('login.backToLogin')}</Text>
          </Button>
        )}
      </YStack>
    </KeyboardAvoidingView>
  );
}
