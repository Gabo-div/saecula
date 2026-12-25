import { Linking } from 'react-native';

const WEB_URL = process.env.EXPO_PUBLIC_WEB_URL ?? 'https://saecula.app';
const PLAY_URL = 'https://play.google.com/store/apps/details?id=com.saecula.app';

export const openPrivacyPolicy = (lang: string) =>
  void Linking.openURL(`${WEB_URL}/${lang === 'es' ? 'privacidad' : 'privacy'}`).catch(() => {});

export const openPlayStore = () => void Linking.openURL(PLAY_URL).catch(() => {});
