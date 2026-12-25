import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { getFocusedRouteNameFromRoute, type NavigatorScreenParams } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useState } from 'react';

import { TabBar } from '@/navigation/TabBar';
import { BibleScreen } from '@/screens/BibleScreen';
import { CalendarHubScreen } from '@/screens/CalendarHubScreen';
import { CatechismScreen } from '@/screens/CatechismScreen';
import { ChatScreen } from '@/screens/ChatScreen';
import { CelebrationsScreen } from '@/screens/CelebrationsScreen';
import { ConversationsScreen } from '@/screens/ConversationsScreen';
import { DailyReadingsScreen } from '@/screens/DailyReadingsScreen';
import { DeleteAccountScreen } from '@/screens/DeleteAccountScreen';
import { ExploreScreen } from '@/screens/ExploreScreen';
import { SaintsIndexScreen } from '@/screens/SaintsIndexScreen';
import { SaintDetailScreen } from '@/screens/SaintDetailScreen';
import { FeedbackScreen } from '@/screens/FeedbackScreen';
import { GuidedPrayerScreen } from '@/screens/GuidedPrayerScreen';
import { HomeScreen } from '@/screens/HomeScreen';
import { PrayerDetailScreen } from '@/screens/PrayerDetailScreen';
import { PrayersHubScreen } from '@/screens/PrayersHubScreen';
import { ApiKeysScreen } from '@/screens/ApiKeysScreen';
import { ProfileScreen } from '@/screens/ProfileScreen';
import { SaintsScreen } from '@/screens/SaintsScreen';
import { SavedVersesScreen } from '@/screens/SavedVersesScreen';
import { SettingsScreen } from '@/screens/SettingsScreen';
import { StreakScreen } from '@/screens/StreakScreen';
import { ShareScreen } from '@/screens/ShareScreen';
import { SelectionSheet } from '@/components/SelectionSheet';
import { StreakCelebration } from '@/components/StreakCelebration';
import { useSelectionStore } from '@/store/selectionUiStore';
import { useStreakStore } from '@/store/streakStore';
import { useAppTheme } from '@/store/themeStore';

export type RootTabParamList = {
  Home: undefined;
  Bible: undefined;
  Catechism: undefined;
  Explore: NavigatorScreenParams<ExploreStackParamList> | undefined;
  Calendar: NavigatorScreenParams<CalendarStackParamList> | undefined;
  Prayers: NavigatorScreenParams<PrayersStackParamList> | undefined; // from Home; hidden tab
  Ask: NavigatorScreenParams<AskStackParamList> | undefined; // from Home; hidden tab
  Profile: NavigatorScreenParams<ProfileStackParamList> | undefined; // reachable from Home; hidden from the tab bar
  Streak: undefined; // reachable from Home; hidden from the tab bar
  Share: undefined; // opened from the selection sheet; hidden from the tab bar
};

// Ask (hidden tab, opened from Home): the AI chat and its conversation history.
// Bible/Catechism are registered here too so citations tapped in the chat push
// them onto the stack and back returns to the conversation.
export type AskStackParamList = {
  Chat: { conversationId?: string } | undefined;
  Conversations: undefined;
  Bible: undefined;
  Catechism: undefined;
};

// The Calendar tab hosts a stack: a hub of dated sections (daily readings,
// saints, celebrations) that push on top of it. SaintDetail is reachable from a
// tapped santoral row.
export type CalendarStackParamList = {
  CalendarHome: undefined;
  DailyReadings: { date?: string } | undefined;
  SaintsCalendar: undefined;
  Celebrations: undefined;
  SaintDetail: { key: string };
};

// The Explore tab hosts a stack: a landing hub → the saints index → a saint's
// profile. `key` is our saint id (SAINT.*) or a romcal day id.
export type ExploreStackParamList = {
  ExploreHome: undefined;
  SaintsIndex: undefined;
  SaintDetail: { key: string };
};

// Prayers (hidden tab, opened from Home): a hub of individual + guided
// prayers, each opening its own page.
export type PrayersStackParamList = {
  PrayersHome: undefined;
  PrayerDetail: { prayerId: string };
  GuidedPrayer: { guidedId: string };
};

// The Profile tab hosts its own stack so Settings pushes on top of it.
export type ProfileStackParamList = {
  ProfileHome: undefined;
  SavedVerses: undefined;
  Settings: undefined;
  ApiKeys: undefined;
  Feedback: undefined;
  DeleteAccount: undefined;
};

const Tab = createBottomTabNavigator<RootTabParamList>();
const CalendarStack = createNativeStackNavigator<CalendarStackParamList>();
const ExploreStack = createNativeStackNavigator<ExploreStackParamList>();
const PrayersStack = createNativeStackNavigator<PrayersStackParamList>();
const ProfileStack = createNativeStackNavigator<ProfileStackParamList>();
const AskStack = createNativeStackNavigator<AskStackParamList>();

function AskStackNavigator() {
  const c = useAppTheme();
  return (
    <AskStack.Navigator
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}
    >
      <AskStack.Screen name="Chat" getComponent={() => ChatScreen} />
      <AskStack.Screen name="Conversations" getComponent={() => ConversationsScreen} />
      <AskStack.Screen name="Bible" getComponent={() => BibleScreen} />
      <AskStack.Screen name="Catechism" getComponent={() => CatechismScreen} />
    </AskStack.Navigator>
  );
}

function CalendarStackNavigator() {
  const c = useAppTheme();
  return (
    <CalendarStack.Navigator
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}
    >
      <CalendarStack.Screen name="CalendarHome" getComponent={() => CalendarHubScreen} />
      <CalendarStack.Screen name="DailyReadings" getComponent={() => DailyReadingsScreen} />
      <CalendarStack.Screen name="SaintsCalendar" getComponent={() => SaintsScreen} />
      <CalendarStack.Screen name="Celebrations" getComponent={() => CelebrationsScreen} />
      <CalendarStack.Screen name="SaintDetail" getComponent={() => SaintDetailScreen} />
    </CalendarStack.Navigator>
  );
}

function ExploreStackNavigator() {
  const c = useAppTheme();
  return (
    <ExploreStack.Navigator
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}
    >
      <ExploreStack.Screen name="ExploreHome" getComponent={() => ExploreScreen} />
      <ExploreStack.Screen name="SaintsIndex" getComponent={() => SaintsIndexScreen} />
      <ExploreStack.Screen name="SaintDetail" getComponent={() => SaintDetailScreen} />
    </ExploreStack.Navigator>
  );
}

function PrayersStackNavigator() {
  const c = useAppTheme();
  return (
    <PrayersStack.Navigator
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}
    >
      <PrayersStack.Screen name="PrayersHome" getComponent={() => PrayersHubScreen} />
      <PrayersStack.Screen name="PrayerDetail" getComponent={() => PrayerDetailScreen} />
      <PrayersStack.Screen name="GuidedPrayer" getComponent={() => GuidedPrayerScreen} />
    </PrayersStack.Navigator>
  );
}

function ProfileStackNavigator() {
  const c = useAppTheme();
  return (
    <ProfileStack.Navigator
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}
    >
      <ProfileStack.Screen name="ProfileHome" getComponent={() => ProfileScreen} />
      <ProfileStack.Screen name="SavedVerses" getComponent={() => SavedVersesScreen} />
      <ProfileStack.Screen name="Settings" getComponent={() => SettingsScreen} />
      <ProfileStack.Screen name="ApiKeys" getComponent={() => ApiKeysScreen} />
      <ProfileStack.Screen name="Feedback" getComponent={() => FeedbackScreen} />
      <ProfileStack.Screen name="DeleteAccount" getComponent={() => DeleteAccountScreen} />
    </ProfileStack.Navigator>
  );
}

export function RootTabs() {
  return (
    <>
      <Tab.Navigator
        backBehavior="history"
        screenOptions={{ headerShown: false }}
        tabBar={(props) => <TabBar {...props} />}
      >
        <Tab.Screen name="Home" getComponent={() => HomeScreen} />
        <Tab.Screen name="Bible" getComponent={() => BibleScreen} />
        <Tab.Screen name="Catechism" getComponent={() => CatechismScreen} />
        <Tab.Screen name="Explore" component={ExploreStackNavigator} />
        <Tab.Screen name="Calendar" component={CalendarStackNavigator} />
        <Tab.Screen
          name="Prayers"
          component={PrayersStackNavigator}
          options={({ route }) => {
            // The guided prayer takes over the full screen — no tab bar.
            const guided = getFocusedRouteNameFromRoute(route) === 'GuidedPrayer';
            return { tabBarStyle: guided ? { display: 'none' } : undefined };
          }}
        />
        {/* Full-screen chat: no tab bar while the Ask stack is focused. */}
        <Tab.Screen name="Ask" component={AskStackNavigator} options={{ tabBarStyle: { display: 'none' } }} />
        <Tab.Screen name="Profile" component={ProfileStackNavigator} />
        <Tab.Screen name="Streak" getComponent={() => StreakScreen} />
        <Tab.Screen name="Share" getComponent={() => ShareScreen} />
      </Tab.Navigator>
      <Sheets />
    </>
  );
}

// Each one is built the first time it opens, and then stays for its way out.
function Sheets() {
  const celebrating = useStreakStore((s) => s.celebrate != null);
  const selecting = useSelectionStore((s) => s.items.length > 0);
  const [met, setMet] = useState({ celebrating, selecting });
  if ((celebrating && !met.celebrating) || (selecting && !met.selecting)) {
    setMet({ celebrating: met.celebrating || celebrating, selecting: met.selecting || selecting });
  }
  return (
    <>
      {met.celebrating && <StreakCelebration />}
      {met.selecting && <SelectionSheet />}
    </>
  );
}
