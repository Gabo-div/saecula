import type { ReactNode } from 'react';
import type { View } from 'react-native';
import { create } from 'zustand';

import type { Spot } from '@/lib/flight';

export interface LandingPlace {
  node: View;
  size: number;
  // The square his whole drawing takes, seen from the corner of the picture.
  bird: Spot;
  picture: ReactNode;
}

interface OpeningState {
  // The picture of Ignis on the first screen: the opening ends on it.
  landing: LandingPlace | null;
  done: boolean;
}

export const useOpeningStore = create<OpeningState>(() => ({ landing: null, done: false }));

// What can wait for the opening does, so as not to take frames from it.
export function afterOpening(work: () => void): void {
  if (useOpeningStore.getState().done) return work();
  const stop = useOpeningStore.subscribe(({ done }) => {
    if (!done) return;
    stop();
    work();
  });
}
