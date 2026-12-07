// 0.8: share the result of Dagens räd as a short text, and help the player install the app.
// Pure helpers plus a thin wrapper around navigator.share / the clipboard.

type T = (key: string, params?: Record<string, string | number>) => string

export type DailyResult = { day: string; stars: number; moves: number; waits: number; streak: number; url: string }

/** A short text in the style of Wordle: the day, the stars, moves and waits and the streak. Nothing about the solution. */
export function dailyShareText(t: T, tn: (key: string, n: number) => string, r: DailyResult): string {
  const stars = '⭐'.repeat(Math.max(0, Math.min(3, r.stars))) + '☆'.repeat(3 - Math.max(0, Math.min(3, r.stars)))
  const lines = [
    t('share.title', { day: r.day }),
    t('share.line', { stars, moves: r.moves, waits: r.waits }),
  ]
  if (r.streak > 0) lines.push(t('share.streak', { days: tn('days', r.streak) }))
  if (r.url) lines.push(r.url)
  return lines.join('\n')
}

export type ShareResult = 'shared' | 'copied' | 'cancelled' | 'failed'
type Nav = {
  share?: (data: { text: string }) => Promise<void>
  clipboard?: { writeText(text: string): Promise<void> }
}
/** Share with the phone's own share sheet when there is one, otherwise copy the text. */
export async function shareText(text: string, nav: Nav): Promise<ShareResult> {
  if (typeof nav.share === 'function') {
    try { await nav.share({ text }); return 'shared' } catch (e) {
      if ((e as { name?: string })?.name === 'AbortError') return 'cancelled'
      // Some browsers refuse (e.g. not allowed here) – fall back to the clipboard.
    }
  }
  try {
    if (!nav.clipboard) return 'failed'
    await nav.clipboard.writeText(text)
    return 'copied'
  } catch { return 'failed' }
}

// ---------------------------------------------------------------- installing

export const INSTALL_SEEN_KEY = 'viking-loot-0.8-install-seen'

/** iPhone, iPod or iPad (an iPad says it is a Mac with a touch screen). */
export function isIos(ua: string, platform = '', touchPoints = 0): boolean {
  return /iPad|iPhone|iPod/.test(ua) || (platform === 'MacIntel' && touchPoints > 1)
}

/** The iPhone guide is shown once by itself: on iOS, in the browser (not the installed app), after the first won raid. */
export function offerIosGuide(o: { ios: boolean; standalone: boolean; seen: boolean; raidsWon: number }): boolean {
  return o.ios && !o.standalone && !o.seen && o.raidsWon >= 1
}
