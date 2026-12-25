import { accountApi } from './api'
import { useAuth } from './auth-store'
import { useBookmarks } from './bookmarks'
import { loadPreferences } from './settings'
import { useStreak } from './streak'

// startSession brings what the account keeps. Each part shows as it arrives, and the
// pages work without the ones that fail.
export function startSession() {
  const { token } = useAuth.getState()
  accountApi
    .get()
    .then(({ role }) => {
      // By now they may have signed out, or in as someone else.
      if (role && useAuth.getState().token === token) useAuth.setState({ role })
    })
    .catch(() => {})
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
