import { AxiosError, type InternalAxiosRequestConfig } from 'axios';

import { useAuthStore } from '@/store/authStore';
import { api, fetchBooks, todayLocalISO } from './client';

const user = { id: '1', email: 'a@b.c', email_verified: true, role: 'user' } as const;

function answer(status: number) {
  const seen: InternalAxiosRequestConfig[] = [];
  api.defaults.adapter = async (config) => {
    seen.push(config);
    const response = { data: {}, status, statusText: '', headers: {}, config };
    if (status >= 400) throw new AxiosError('failed', undefined, config, null, response);
    return response;
  };
  return seen;
}

beforeEach(() => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
  useAuthStore.getState().setSession('abc', '2999-01-01T00:00:00Z', user);
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it('attaches the session token', async () => {
  const seen = answer(200);
  await fetchBooks();
  expect(seen[0].headers.Authorization).toBe('Bearer abc');
});

it('drops the session on 401 only', async () => {
  answer(500);
  await expect(fetchBooks()).rejects.toThrow();
  expect(useAuthStore.getState().token).toBe('abc');

  answer(401);
  await expect(fetchBooks()).rejects.toThrow();
  expect(useAuthStore.getState().token).toBeNull();
});

it('treats an expired session as signed out', () => {
  expect(useAuthStore.getState().isAuthenticated()).toBe(true);
  useAuthStore.getState().setSession('abc', '2000-01-01T00:00:00Z', user);
  expect(useAuthStore.getState().isAuthenticated()).toBe(false);
});

it("formats today as the device's local day", () => {
  jest.useFakeTimers().setSystemTime(new Date(2026, 0, 5, 23, 59));
  expect(todayLocalISO()).toBe('2026-01-05');
});
