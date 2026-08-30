import { fetchPreferences } from '@/api/client';
import { useLanguageStore } from '@/store/languageStore';
import { useNotificationsStore } from '@/store/notificationsStore';
import { useReaderPrefs } from '@/store/readerPrefsStore';
import { useReaderStore } from '@/store/readerStore';
import { useThemeStore } from '@/store/themeStore';

// Fetches every synced preference namespace in one call and writes each
// directly into its store's state (bypassing the public setters, which
// would otherwise re-PATCH the value the server just handed back). Call on
// login/launch — server wins over whatever's cached locally. Best-effort:
// errors are swallowed, local/persisted state stays authoritative.
export async function hydrateAllPreferences(): Promise<void> {
  try {
    const prefs = await fetchPreferences();
    if (prefs.notifications) useNotificationsStore.setState(prefs.notifications);
    if (prefs.theme) useThemeStore.setState(prefs.theme);
    if (prefs.language) useLanguageStore.setState({ language: prefs.language.code });
    if (prefs.reader) {
      useReaderPrefs.setState({ fontScale: prefs.reader.fontScale });
      useReaderStore.setState({ translationId: prefs.reader.translationId });
    }
  } catch {
    // best-effort; keep cached values
  }
}
