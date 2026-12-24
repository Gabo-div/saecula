import { useEffect, useState } from 'react';
import { Keyboard, Platform, type KeyboardEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const IOS = Platform.OS === 'ios';

// How far the keyboard rises above the bottom safe area. The app draws edge to
// edge, so Android no longer resizes the window for it, and there
// KeyboardAvoidingView leaves a gap once the keyboard closes.
export function useKeyboardInset(): number {
  const { bottom } = useSafeAreaInsets();
  const [height, setHeight] = useState(0);

  useEffect(() => {
    const onShow = (e: KeyboardEvent) => {
      Keyboard.scheduleLayoutAnimation(e);
      setHeight(e.endCoordinates.height);
    };
    const onHide = (e: KeyboardEvent) => {
      Keyboard.scheduleLayoutAnimation(e);
      setHeight(0);
    };
    const subs = [
      Keyboard.addListener(IOS ? 'keyboardWillShow' : 'keyboardDidShow', onShow),
      Keyboard.addListener(IOS ? 'keyboardWillHide' : 'keyboardDidHide', onHide),
    ];
    return () => subs.forEach((s) => s.remove());
  }, []);

  // Android already leaves the system bar out of the height.
  return Math.max(0, IOS ? height - bottom : height);
}
