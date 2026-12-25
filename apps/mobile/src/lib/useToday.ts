import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { todayLocalISO } from '@saecula/shared/src/lib/dates';

// useToday re-renders with the new date when the app comes back on another
// day. Phones keep apps alive for days, so a screen that only reads the date
// when it mounts keeps showing the old one.
export function useToday(): string {
  const [today, setToday] = useState(todayLocalISO);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setToday(todayLocalISO());
    });
    return () => sub.remove();
  }, []);
  return today;
}
