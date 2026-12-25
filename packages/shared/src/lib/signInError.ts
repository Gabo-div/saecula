// The backend explains its errors in English; these are the texts that say the same.
export function signInErrorKey(status: number | undefined) {
  if (status === 401) return 'login.wrongCredentials';
  if (status === 409) return 'login.emailTaken';
  if (status === 429) return 'login.tooMany';
  if (status === 400) return 'login.checkFields';
  return 'login.connectionFailed';
}
