import '@tamagui/sheet/setup-gesture-handler';

import { Figtree_500Medium } from '@expo-google-fonts/figtree/500Medium';
import { Figtree_500Medium_Italic } from '@expo-google-fonts/figtree/500Medium_Italic';
import { Figtree_600SemiBold } from '@expo-google-fonts/figtree/600SemiBold';
import { Figtree_700Bold } from '@expo-google-fonts/figtree/700Bold';
import { Figtree_800ExtraBold } from '@expo-google-fonts/figtree/800ExtraBold';
import { SourceSerif4_400Regular } from '@expo-google-fonts/source-serif-4/400Regular';
import { SourceSerif4_400Regular_Italic } from '@expo-google-fonts/source-serif-4/400Regular_Italic';
import { SourceSerif4_600SemiBold } from '@expo-google-fonts/source-serif-4/600SemiBold';
import { DarkTheme, DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { TamaguiProvider } from 'tamagui';

import { Opening } from '@/components/opening/Opening';
import i18n from '@/i18n';
import { syncScheduledNotifications } from '@/lib/notifications';
import { endUserSession, startUserSession } from '@/lib/session';
import { navigationRef } from '@/navigation/ref';
import { RootTabs } from '@/navigation/RootTabs';
import { LoginScreen } from '@/screens/LoginScreen';
import { OnboardingScreen } from '@/screens/OnboardingScreen';
import { useAuthStore } from '@/store/authStore';
import { useLanguageStore } from '@/store/languageStore';
import { useOnboardingStore } from '@/store/onboardingStore';
import { useStreakStore } from '@/store/streakStore';
import { useAppTheme } from '@/store/themeStore';
import { tamaguiConfig } from './tamagui.config';

void SplashScreen.preventAutoHideAsync();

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
  const [fontsLoaded, fontsError] = useFonts({
    Figtree_500Medium,
    Figtree_500Medium_Italic,
    Figtree_600SemiBold,
    Figtree_700Bold,
    Figtree_800ExtraBold,
    SourceSerif4_400Regular,
    SourceSerif4_400Regular_Italic,
    SourceSerif4_600SemiBold,
  });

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
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: c.bg }}>
      <SafeAreaProvider>
        <TamaguiProvider config={tamaguiConfig} defaultTheme={isDark ? 'dark' : 'light'}>
          <StatusBar style={isDark ? 'light' : 'dark'} />
          {ready && signedIn && (
            <NavigationContainer theme={navigationTheme} ref={navigationRef}>
              <RootTabs />
            </NavigationContainer>
          )}
          {ready && !signedIn && <Welcome />}
          <Opening />
        </TamaguiProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
