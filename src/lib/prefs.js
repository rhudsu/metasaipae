import { useAuth } from '../auth'

export const DEFAULT_PREFS = {
  discoverable: true,
  allow_comments: true,
  hide_new: false,
  share_checkins: true,
  share_photo: true,
  post_projects: true,
}

export const prefsOf = (profile) => ({ ...DEFAULT_PREFS, ...(profile?.prefs || {}) })

export function usePrefs() {
  return prefsOf(useAuth().profile)
}

// Como o app Metas aparece no relógio (profiles.prefs.watch). O relógio lê pelo watch_today.
export const WATCH_DEFAULTS = {
  showNext: true,
  vibrate: true,
  startPending: false,
  hideOffDay: false,
  holdMs: 900,
  aura: 'always',
  feed: true,
  hidden: [],
}

export const watchPrefsOf = (profile) => ({ ...WATCH_DEFAULTS, ...(profile?.prefs?.watch || {}) })
