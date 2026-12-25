import { useAuth } from './auth-store'
import { useBookmarks } from './bookmarks'
import { loadPreferences } from './settings'
import { useStreak } from './streak'

// startSession brings what the account keeps. Each part shows as it arrives, and the
// pages work without the ones that fail.
export function startSession() {
  loadPreferences().catch(() => {})
  useBookmarks.getState().load().catch(() => {})
  void useStreak.getState().refresh()
}

// endAccount forgets the person who was signed in, but not the look of the site.
export function endAccount() {
  useAuth.getState().clear()
  useBookmarks.setState(useBookmarks.getInitialState())
  useStreak.setState(useStreak.getInitialState())
}
