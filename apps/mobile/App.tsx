import '@tamagui/sheet/setup-gesture-handler';

import { DarkTheme, DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { TamaguiProvider } from 'tamagui';

import i18n from '@/i18n';
import { syncScheduledNotifications } from '@/lib/notifications';
import { endUserSession, startUserSession } from '@/lib/session';
import { navigationRef } from '@/navigation/ref';
import { RootTabs } from '@/navigation/RootTabs';
import { LoginScreen } from '@/screens/LoginScreen';
import { useAuthStore } from '@/store/authStore';
import { useLanguageStore } from '@/store/languageStore';
import { useStreakStore } from '@/store/streakStore';
import { useAppTheme } from '@/store/themeStore';
import { tamaguiConfig } from './tamagui.config';

export default function App() {
  // Theme (mode + accent) comes from the persisted theme store; every
  // color below follows it live.
  const c = useAppTheme();

  // Subscribing to the token makes the app flip between screens on
  // login/logout (including automatic logout from the 401 interceptor).
  const token = useAuthStore((s) => s.token);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  // The language store is the single source of truth (persisted, also
  // drives ?lang= on the API); i18next follows it.
  const language = useLanguageStore((s) => s.language);
  useEffect(() => {
    if (i18n.language === language) return;
    void i18n.changeLanguage(language).then(() => {
      // Scheduled reminders carry their text, so they are written again.
      if (isAuthenticated()) void syncScheduledNotifications().catch(() => {});
    });
  }, [language, isAuthenticated]);

  // Load the user's data on login and forget it on logout. Coming back to the
  // foreground refreshes the streak, which also re-syncs the reminders: the
  // app may have been left open since yesterday.
  useEffect(() => {
    if (!(token && isAuthenticated())) return;
    void startUserSession();

    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void useStreakStore.getState().refresh();
    });
    return () => {
      sub.remove();
      endUserSession();
    };
  }, [token, isAuthenticated]);

  const isDark = c.mode !== 'light';
  const navigationTheme = {
    ...(isDark ? DarkTheme : DefaultTheme),
    colors: {
      ...(isDark ? DarkTheme.colors : DefaultTheme.colors),
      primary: c.accent,
      background: c.bg,
      card: c.bg,
      text: c.text,
      border: c.border,
      notification: c.card,
    },
  };

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <TamaguiProvider config={tamaguiConfig} defaultTheme={isDark ? 'dark' : 'light'}>
          <StatusBar style={isDark ? 'light' : 'dark'} />
          {token && isAuthenticated() ? (
            <NavigationContainer theme={navigationTheme} ref={navigationRef}>
              <RootTabs />
            </NavigationContainer>
          ) : (
            <LoginScreen />
          )}
        </TamaguiProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
