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
