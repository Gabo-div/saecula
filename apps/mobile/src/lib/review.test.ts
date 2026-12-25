import AsyncStorage from '@react-native-async-storage/async-storage';
import * as StoreReview from 'expo-store-review';

import { askForReviewOnce } from './review';

jest.mock('expo-store-review', () => ({
  isAvailableAsync: jest.fn().mockResolvedValue(true),
  requestReview: jest.fn().mockResolvedValue(undefined),
}));

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
});

it('waits for a week of streak', async () => {
  await askForReviewOnce(6);
  expect(StoreReview.requestReview).not.toHaveBeenCalled();
  await askForReviewOnce(7);
  expect(StoreReview.requestReview).toHaveBeenCalledTimes(1);
});

it('asks only once', async () => {
  await askForReviewOnce(7);
  await askForReviewOnce(8);
  expect(StoreReview.requestReview).toHaveBeenCalledTimes(1);
});

it('keeps the question for later on a phone without a store', async () => {
  (StoreReview.isAvailableAsync as jest.Mock).mockResolvedValueOnce(false);
  await askForReviewOnce(7);
  expect(StoreReview.requestReview).not.toHaveBeenCalled();
  await askForReviewOnce(8);
  expect(StoreReview.requestReview).toHaveBeenCalledTimes(1);
});

it('a store that fails is nobody’s problem', async () => {
  (StoreReview.requestReview as jest.Mock).mockRejectedValueOnce(new Error('no Play'));
  await expect(askForReviewOnce(7)).resolves.toBeUndefined();
});
