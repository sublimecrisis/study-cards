import { db } from './db'
import { isDue } from './srs'

/**
 * The red number on the app icon: how many cards are due. iPhone home-screen apps only show
 * it once notifications are allowed (Settings → App icon badge). Elsewhere it may just work.
 */
export const badgeSupported = () => typeof navigator !== 'undefined' && 'setAppBadge' in navigator

export async function updateAppBadge() {
  if (!badgeSupported()) return
  try {
    const now = Date.now()
    let n = 0
    await db.cards.each((c) => {
      if (!c.deleted && isDue(c, now)) n++
    })
    if (n) await navigator.setAppBadge(n)
    else await navigator.clearAppBadge()
  } catch {
    /* not allowed (yet) */
  }
}

export async function enableAppBadge(): Promise<string> {
  if (!badgeSupported()) return "This browser can't show a number on the app icon. On iPhone, open Study Cards from its home-screen icon."
  if (typeof Notification !== 'undefined' && Notification.permission !== 'granted') {
    const p = await Notification.requestPermission()
    if (p !== 'granted') return 'Not allowed. You can change this in iPhone Settings → Notifications → Study Cards.'
  }
  await updateAppBadge()
  return 'On ✓ The icon shows how many cards are due.'
}
