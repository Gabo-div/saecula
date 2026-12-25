import AsyncStorage from '@react-native-async-storage/async-storage';
import * as StoreReview from 'expo-store-review';

const ASKED = 'saecula-review-asked';
const WEEK = 7;

// Asks for a review in the store once, after the first week of streak: by then
// people know the app, and they have just finished what they came to do. The
// store decides whether the question really shows.
export async function askForReviewOnce(streak: number): Promise<void> {
  if (streak < WEEK) return;
  try {
    if (await AsyncStorage.getItem(ASKED)) return;
    if (!(await StoreReview.isAvailableAsync())) return;
    await AsyncStorage.setItem(ASKED, '1');
    await StoreReview.requestReview();
  } catch {
    // best-effort: a phone without Play services has no store to ask in
  }
}
