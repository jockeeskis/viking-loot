// 0.8: the app's tabs, the map's one-world-at-a-time view and the sail that sweeps between levels.
// Pure helpers – App.vue and LevelMap.vue hold the state.

export type Tab = 'raid' | 'map' | 'village' | 'yard'
export const TABS: { id: Tab; icon: string }[] = [
  { id: 'raid', icon: '⚔️' },
  { id: 'map', icon: '🗺️' },
  { id: 'village', icon: '🏘️' },
  { id: 'yard', icon: '⛵' },
]
export const isTab = (v: unknown): v is Tab => TABS.some(t => t.id === v)

type World = { first: number; last: number }

/** The world a level belongs to (0 if none). */
export function worldOfLevel(worlds: World[], level: number): number {
  return Math.max(0, worlds.findIndex(w => level >= w.first && level <= w.last))
}

/** The world the map opens on: the one being played in the campaign or against its boss, otherwise the furthest one open. */
export function mapWorldFor(
  worlds: World[],
  at: { mode: string; current: number; bossWorld: number; unlocked: number },
): number {
  if (at.mode === 'campaign') return worldOfLevel(worlds, at.current)
  if (at.mode === 'boss') return Math.min(Math.max(0, at.bossWorld), worlds.length - 1)
  return worldOfLevel(worlds, at.unlocked)
}

/** A finished horizontal swipe: +1 to the next world (finger moved left), -1 to the previous, 0 for none. */
export function swipeStep(dx: number, dy: number, min = 48): -1 | 0 | 1 {
  if (Math.abs(dx) < min || Math.abs(dx) < Math.abs(dy) * 1.5) return 0
  return dx < 0 ? 1 : -1
}

/** The next world shown when stepping, kept inside the map. */
export const stepWorld = (world: number, step: number, count: number) => Math.min(count - 1, Math.max(0, world + step))

/** The sail that sweeps away from the game when a level is shown. */
export type Wipe = { kind: 'level' | 'world' | 'fade'; title: string; world: string | null; ms: number }
export function wipeFor(o: { reduced: boolean; first: boolean; title: string; newWorld: string | null }): Wipe | null {
  if (o.first) return null // the very first level of a start just appears
  if (o.reduced) return { kind: 'fade', title: '', world: null, ms: 260 }
  if (o.newWorld) return { kind: 'world', title: o.title, world: o.newWorld, ms: 1500 }
  return { kind: 'level', title: o.title, world: null, ms: 750 }
}
