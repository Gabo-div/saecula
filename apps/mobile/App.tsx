import { DarkTheme, DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Opening } from '@/components/opening';
import i18n from '@/i18n';
import { syncScheduledNotifications } from '@/lib/notifications';
import { endUserSession, startUserSession } from '@/lib/session';
import { navigationRef } from '@/navigation/ref';
import { RootTabs } from '@/navigation/RootTabs';
import { LoginScreen } from '@/screens/LoginScreen';
import { OnboardingScreen } from '@/screens/OnboardingScreen';
import { useAuthStore } from '@/store/authStore';
import { useDayStore } from '@/store/dayStore';
import { useLanguageStore } from '@/store/languageStore';
import { useOnboardingStore } from '@/store/onboardingStore';
import { useReaderStore } from '@/store/readerStore';
import { useStreakStore } from '@/store/streakStore';
import { useAppTheme } from '@/store/themeStore';
import { FONT_FILES } from '@/theme/fonts';

void SplashScreen.preventAutoHideAsync();
// Home shows them, and what the stores keep on the phone is read in one go.
void [useDayStore, useStreakStore, useReaderStore];

// What someone who is not signed in sees.
function Welcome() {
  const seen = useOnboardingStore((s) => s.seen);
  const finish = useOnboardingStore((s) => s.finish);
  const [start, setStart] = useState<'login' | 'register'>('login');
  if (seen === null) return null;
  if (seen) return <LoginScreen start={start} />;
  return (
    <OnboardingScreen
      onDone={(next) => {
        setStart(next);
        finish();
      }}
    />
  );
}

export default function App() {
  const [fontsLoaded, fontsError] = useFonts(FONT_FILES);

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
      notification: c.fill,
    },
  };

  // A font that fails to load is no reason to keep the app shut: the text
  // falls back to the system font.
  const ready = fontsLoaded || fontsError;
  const signedIn = token && isAuthenticated();

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <SafeAreaProvider>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        {ready && signedIn && (
          <NavigationContainer theme={navigationTheme} ref={navigationRef}>
            <RootTabs />
          </NavigationContainer>
        )}
        {ready && !signedIn && <Welcome />}
        <Opening />
      </SafeAreaProvider>
    </View>
  );
}
