import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

interface OnboardingState {
  // null until the phone's storage has answered, so nobody sees it flash by.
  seen: boolean | null;
  finish: () => void;
}

export const useOnboardingStore = create<OnboardingState>()(
  persist(
    (set) => ({
      seen: null,
      finish: () => set({ seen: true }),
    }),
    {
      name: 'saecula-onboarding',
      storage: createJSONStorage(() => AsyncStorage),
      // Runs after a failed read too, or the app would stay shut.
      onRehydrateStorage: () => () => useOnboardingStore.setState((s) => ({ seen: s.seen ?? false })),
    },
  ),
);
