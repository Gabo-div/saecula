import type { InternalAxiosRequestConfig } from 'axios';

import { useAuthStore } from '@/store/authStore';
import { api, deleteAccount, loginWithGoogle, reportAnswer, sendFeedback } from './client';

function answer(data: unknown) {
  const seen: InternalAxiosRequestConfig[] = [];
  api.defaults.adapter = async (config) => {
    seen.push(config);
    return { data, status: 200, statusText: '', headers: {}, config };
  };
  return seen;
}

beforeEach(() => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
  useAuthStore.getState().logout();
});
afterEach(() => jest.restoreAllMocks());

it('a Google token opens a session', async () => {
  const user = { id: '1', email: 'a@gmail.com', email_verified: true, role: 'user' };
  const seen = answer({ token: 'abc', expires_at: '2999-01-01T00:00:00Z', user });
  await loginWithGoogle('google-token');
  expect(seen[0].url).toBe('/auth/google');
  expect(JSON.parse(seen[0].data)).toEqual({ id_token: 'google-token' });
  expect(useAuthStore.getState()).toMatchObject({ token: 'abc', user });
});

it('deleting the account sends the proof', async () => {
  const seen = answer({});
  await deleteAccount({ password: 'secret-word' });
  await deleteAccount({ google_id_token: 'google-token' });
  expect(seen.map((r) => [r.method, r.url, JSON.parse(r.data)])).toEqual([
    ['delete', '/api/account', { password: 'secret-word' }],
    ['delete', '/api/account', { google_id_token: 'google-token' }],
  ]);
});

it('feedback says which app it comes from', async () => {
  const seen = answer({});
  await sendFeedback('The psalm is cut');
  expect(JSON.parse(seen[0].data)).toMatchObject({
    message: 'The psalm is cut',
    platform: expect.stringMatching(/^(android|ios)$/),
    app_version: expect.any(String),
  });
});

it('a reported answer goes with its question', async () => {
  const seen = answer({});
  await reportAnswer({ question: 'Who wrote the Psalms?', answer: 'Saint Peter.', message: '' });
  expect(seen[0].url).toBe('/api/feedback');
  expect(JSON.parse(seen[0].data)).toMatchObject({
    question: 'Who wrote the Psalms?',
    answer: 'Saint Peter.',
    message: '',
    platform: expect.stringMatching(/^(android|ios)$/),
    app_version: expect.any(String),
  });
});
