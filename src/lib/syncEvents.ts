// Tiny, dependency-free signal so settings modules (also imported by server routes)
// can tell the browser-side cloud sync that something changed.
export const SETTINGS_CHANGED_EVENT = 'liss-settings-changed'
export const SETTINGS_STAMP_KEY = 'liss-settings-updated-at'

export function markSettingsChanged(): void {
  if (typeof window === 'undefined') return
  localStorage.setItem(SETTINGS_STAMP_KEY, new Date().toISOString())
  window.dispatchEvent(new Event(SETTINGS_CHANGED_EVENT))
}
