import { signInErrorKey } from './signInError';

test('what goes wrong when signing in has a text in each language', () => {
  expect(signInErrorKey(401)).toBe('login.wrongCredentials');
  expect(signInErrorKey(409)).toBe('login.emailTaken');
  expect(signInErrorKey(429)).toBe('login.tooMany');
  expect(signInErrorKey(400)).toBe('login.checkFields');
  expect(signInErrorKey(500)).toBe('login.connectionFailed');
  expect(signInErrorKey(undefined)).toBe('login.connectionFailed');
});
