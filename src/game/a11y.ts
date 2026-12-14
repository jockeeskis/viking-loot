// Screen reader (0.9): the game is drawn on a canvas a screen reader cannot see, so every move is
// also told in words in a live region – who was sent, what was taken, the seats and what can be chosen next.
import { SELECTABLE, isAvailable, mainSeats, cartLeft, type GameState } from './engine.ts'
import { whoOf, lossExplanation } from './feedback.ts'
import { t, tn, say, whoText } from './i18n.ts'
import type { LootColor } from './engine.ts'

const COLORS: LootColor[] = ['red', 'blue', 'yellow']
const list = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} ${t('list.and')} ${names[names.length - 1]}` : names[0] ?? '')

/** The vikings that can be chosen, numbered as the keys 1–3. */
export function describeQueue(s: GameState): string {
  const front = s.queue.slice(0, SELECTABLE)
  if (!front.length) return t('a11y.emptyQueue')
  return t('a11y.front', { list: front.map((v, i) => `${i + 1}: ${whoText(whoOf(v))}`).join(', ') })
}

/** Loot left, the colours within reach and the seats on the main ship. */
export function describeBoard(s: GameState): string {
  const loot = s.loot.filter(l => l.kind === 'loot' && !l.collected)
  const open = loot.filter(l => isAvailable(s, l) && !l.hidden)
  const colors = COLORS.filter(c => open.some(l => l.color === c)).map(c => t(`color.${c}`))
  if (open.some(l => l.gold)) colors.push(t('a11y.gold'))
  const slots = s.ships[0]?.slots ?? 3
  return [
    `${tn('a11y.left', loot.length)}.`,
    colors.length ? t('a11y.reach', { colors: list(colors) }) : t('a11y.reachNone'),
    t('a11y.seats', { n: mainSeats(s), slots }),
    ...(s.cart ? [t(s.cartIn ? 'a11y.cartIn' : 'a11y.cartOut', { n: cartLeft(s) })] : []),
  ].join(' ')
}

/** The end of a raid, or what the board looks like now. */
function describeNow(s: GameState): string {
  if (s.status === 'won') return t('a11y.won')
  if (s.status === 'lost') {
    const why = lossExplanation(s)
    return why ? `${t('a11y.lost')} ${say(why)}` : t('a11y.lost')
  }
  return `${describeBoard(s)} ${describeQueue(s)}`
}

/** A new raid: its name, the board and the keys. */
export function describeStart(s: GameState, title: string): string {
  return `${title}. ${describeNow(s)} ${t('a11y.keys')}`
}

/** One move, told from the engine's events. */
export function describeMove(before: GameState, after: GameState, vikingId: string): string {
  const v = before.queue.find(x => x.id === vikingId)
  const parts: string[] = []
  if (v) parts.push(t('a11y.sent', { who: whoText(whoOf(v)) }))
  const took = after.events.filter(e => e.type === 'collect' && e.vikingId === vikingId && !e.fromWaiting).length
  const waiters = after.events.filter(e => e.type === 'collect' && e.fromWaiting).length
  if (took) parts.push(tn('a11y.took', took))
  if (after.events.some(e => e.type === 'wait' && e.vikingId === vikingId)) parts.push(t('a11y.sat'))
  else if (!took && v?.kind !== 'scout') parts.push(t('a11y.tookNothing'))
  if (waiters) parts.push(tn('a11y.waitersTook', waiters))
  const covered = after.events.reduce((n, e) => n + (e.type === 'cavein' ? e.covered.length : 0), 0)
  if (covered) parts.push(tn('a11y.cavein', covered))
  parts.push(describeNow(after))
  return parts.join(' ')
}

export const describeUndo = (s: GameState) => `${t('a11y.undo')} ${describeNow(s)}`

/** The hint as words: which key and which viking. */
export function describeHint(s: GameState, vikingId: string): string {
  const i = s.queue.findIndex(v => v.id === vikingId)
  return i < 0 ? '' : t('a11y.hint', { n: i + 1, who: whoText(whoOf(s.queue[i])) })
}
