import { requireNativeModule } from 'expo';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { follow, type NativeOpening } from './follow';

function FollowedOpening() {
  useEffect(() => {
    SplashScreen.hide();
    return follow(requireNativeModule<NativeOpening>('Opening'));
  }, []);
  return null;
}

// Android draws it on its own from before JavaScript starts, see modules/opening. This
// one is for iOS and for the development build, and it must look the same.
export const Opening: () => React.ReactNode =
  Platform.OS === 'android' && !__DEV__
    ? FollowedOpening
    : // eslint-disable-next-line @typescript-eslint/no-require-imports -- leaves it out of the Android release
      require('./Opening').Opening;
