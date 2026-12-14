// Hjältemod (0.8): the campaign's levels again, harder. A world's Hjältemod opens when its boss is beaten.
// The ship has two seats instead of three, there is no undo and no hint, and the 👑 hero crown is only
// given for a win with at most the level's hero limit of waits (its par).
// Every rule below was found with the solver and is checked by hero.test.ts and `npm run check-levels`.
import { levels, worlds, type Level } from './levels.ts'
import type { Progress } from './progress.ts'

/** Hero seats on the main ship. */
export const HERO_SLOTS = 2
/**
 * Levels (by index) that cannot be won at all with two seats. They keep three seats, and the crown asks
 * for a win at par without undo or hints. (Asking for no wait at all is impossible here: every one of
 * them needs at least one.)
 */
export const HERO_KEEPS_THREE = [9, 11, 21, 25, 29, 34, 35, 51, 63, 70, 78, 79, 82, 95]
/** Levels that can be won with two seats, but only with one wait more than the level's par. */
export const HERO_EXTRA_WAIT = [8, 41, 73, 77]

export type HeroRule = { slots: number; waits: number }

/** The seats and the most waits a level allows in Hjältemod. */
export function heroRule(index: number): HeroRule {
  const l = levels[index]
  const slots = l.ships?.[0]?.slots ?? 3
  if (HERO_KEEPS_THREE.includes(index)) return { slots, waits: l.par }
  return { slots: Math.min(slots, HERO_SLOTS), waits: l.par + (HERO_EXTRA_WAIT.includes(index) ? 1 : 0) }
}

/** A level as it is played in Hjältemod: fewer seats, and the hero limit as its par (so 3★ = the crown). */
export function heroLevel(index: number): Level {
  const l = levels[index]
  const rule = heroRule(index)
  const ships = l.ships ? [{ ...l.ships[0], slots: rule.slots }, ...l.ships.slice(1)] : [{ slots: rule.slots }]
  return { ...l, ships, par: rule.waits }
}

/** A world's Hjältemod is open once its boss is beaten. */
export const heroOpen = (p: Pick<Progress, 'bossStars'>, world: number) => (p.bossStars[world] ?? 0) > 0
/** Whether any world's Hjältemod is open (the daily quests then may ask for a hero win). */
export const anyHeroOpen = (p: Pick<Progress, 'bossStars'>) => worlds.some((_, w) => heroOpen(p, w))

/** The levels of a world (only those that exist). */
const levelsOf = (world: number) => {
  const w = worlds[world]
  if (!w) return []
  const last = Math.min(w.last, levels.length - 1)
  return Array.from({ length: Math.max(0, last - w.first + 1) }, (_, k) => w.first + k)
}
/** Crowns won in a world, and how many there are. */
export function worldCrowns(crowns: number[], world: number): [number, number] {
  const all = levelsOf(world)
  return [all.filter(i => crowns.includes(i)).length, all.length]
}
/** Every crown of a world is won (the world's hero sail). */
export const heroWorldDone = (crowns: number[], world: number) => {
  const [n, max] = worldCrowns(crowns, world)
  return max > 0 && n === max
}

/** Record a crown (kept sorted, each level once). Returns a new object. */
export function recordCrown(p: Progress, index: number): Progress {
  if (p.heroCrowns.includes(index)) return p
  return { ...p, heroCrowns: [...p.heroCrowns, index].sort((a, b) => a - b) }
}
