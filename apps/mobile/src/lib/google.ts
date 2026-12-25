import { GoogleSignin, isErrorWithCode, isSuccessResponse, statusCodes } from '@react-native-google-signin/google-signin';
import { Platform } from 'react-native';

const CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID;

// iOS needs its own client id and URL scheme, and Apple asks for its own sign-in
// next to Google's.
export const googleEnabled = Platform.OS === 'android' && !!CLIENT_ID;

// askGoogle lets the person choose a Google account and returns its ID token for
// our backend, or null when they close the list.
export async function askGoogle(): Promise<string | null> {
  GoogleSignin.configure({ webClientId: CLIENT_ID });
  // Without this it would take the last account again without asking.
  await GoogleSignin.signOut();
  try {
    await GoogleSignin.hasPlayServices();
    const response = await GoogleSignin.signIn();
    return isSuccessResponse(response) ? response.data.idToken : null;
  } catch (e) {
    if (isErrorWithCode(e) && e.code === statusCodes.IN_PROGRESS) return null;
    throw e;
  }
}
