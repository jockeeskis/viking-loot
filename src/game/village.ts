// Vikingabyn (0.8): a village that grows by itself as the player reaches milestones. Pure meta –
// nothing is spent and nothing changes the rules. The village is worked out from what the game
// already stores (statistics, stars, bosses, crowns and runes); the only thing saved is which
// building levels the player has already been shown.
import { levels, worlds } from './levels.ts'
import type { Progress } from './progress.ts'
import type { Stats } from './achievements.ts'
// achievements.ts imports this module too, so only functions are used from it (at call time).
import { totalStars, unlockedShips } from './achievements.ts'
import type { QuestProgress } from './quests.ts'
import { heroWorldDone } from './hero.ts'

export type BuildingId = 'longhouse' | 'harbour' | 'smithy' | 'meadhall' | 'runestone' | 'temple' | 'shipwright' | 'jarl' | 'statue'

/** One milestone. `world`: every level of that world won; `boss`: that world's boss beaten. */
export type Goal =
  | { kind: 'loot' | 'stars' | 'runes' | 'ships' | 'bosses' | 'heroWorlds' | 'daily' | 'kegs' | 'gold'; n: number }
  | { kind: 'world' | 'boss'; world: number }

export type Building = { id: BuildingId; icon: string; name: string; text: string; goals: Goal[] }

/** The nine buildings, each with 1–3 levels (one goal per level, reached in order). */
export const BUILDINGS: Building[] = [
  {
    id: 'longhouse', icon: '🏠', name: 'Långhuset', text: 'Här bor besättningen. Ju mer ni plundrar, desto längre blir huset.',
    goals: [{ kind: 'loot', n: 50 }, { kind: 'loot', n: 300 }, { kind: 'loot', n: 1000 }],
  },
  {
    id: 'harbour', icon: '⚓', name: 'Hamnen', text: 'Bryggorna där långskeppen lägger till efter räderna.',
    goals: [{ kind: 'world', world: 0 }, { kind: 'world', world: 1 }, { kind: 'daily', n: 10 }],
  },
  {
    id: 'smithy', icon: '🔨', name: 'Smedjan', text: 'Smeden lagar yxor och smider nycklar till de låsta kistorna.',
    goals: [{ kind: 'world', world: 2 }, { kind: 'world', world: 3 }, { kind: 'kegs', n: 25 }],
  },
  {
    id: 'meadhall', icon: '🍺', name: 'Mjödhallen', text: 'Här firas varje stjärna med mjöd och sång.',
    goals: [{ kind: 'stars', n: 100 }, { kind: 'stars', n: 175 }, { kind: 'stars', n: 250 }],
  },
  {
    id: 'runestone', icon: '🪨', name: 'Runstenen', text: 'Runorna från de dagliga uppdragen ristas in i stenen.',
    goals: [{ kind: 'runes', n: 30 }, { kind: 'runes', n: 60 }, { kind: 'runes', n: 100 }],
  },
  {
    id: 'temple', icon: '🔥', name: 'Templet', text: 'Ett hov åt gudarna, som växer för varje rike ni klarar.',
    goals: [{ kind: 'world', world: 4 }, { kind: 'world', world: 5 }, { kind: 'bosses', n: 7 } /* the seven bosses of 0.8 – a later boss never takes a level away */],
  },
  {
    id: 'shipwright', icon: '🪚', name: 'Skeppsbyggaren', text: 'Varvet där nya långskepp tar form.',
    goals: [{ kind: 'ships', n: 5 }, { kind: 'ships', n: 7 }, { kind: 'ships', n: 8 } /* the eight ships of 0.8 */],
  },
  {
    id: 'jarl', icon: '🛡️', name: 'Jarlens gård', text: 'Gården där jarlen bor – byns stolthet.',
    goals: [{ kind: 'world', world: 6 }, { kind: 'boss', world: 6 }, { kind: 'gold', n: 84 } /* as many as 0.8 had levels */],
  },
  {
    id: 'statue', icon: '🗿', name: 'Hjältestatyn', text: 'En staty för den som klarar Hjältemodet.',
    goals: [{ kind: 'heroWorlds', n: 1 }, { kind: 'heroWorlds', n: 4 }, { kind: 'heroWorlds', n: worlds.length }],
  },
]
export const MAX_LEVEL = 3

/** What the village is worked out from. */
export type VillageCtx = { stats: Pick<Stats, 'lootTaken' | 'dailyWins' | 'kegsBlown'>; progress: Progress; quests?: Pick<QuestProgress, 'runes'> }

/** How far along a goal is: [now, target]. */
export function goalProgress(g: Goal, c: VillageCtx): [number, number] {
  const p = c.progress
  switch (g.kind) {
    case 'loot': return [c.stats.lootTaken, g.n]
    case 'daily': return [c.stats.dailyWins, g.n]
    case 'kegs': return [c.stats.kegsBlown, g.n]
    case 'stars': return [totalStars(p), g.n]
    case 'runes': return [c.quests?.runes ?? 0, g.n]
    case 'ships': return [unlockedShips(p).length, g.n]
    case 'bosses': return [(p.bossStars ?? []).filter(s => (s ?? 0) > 0).length, g.n]
    case 'heroWorlds': return [worlds.filter((_, w) => heroWorldDone(p.heroCrowns ?? [], w)).length, g.n]
    case 'gold': return [p.stars.slice(0, levels.length).filter(s => (s ?? 0) >= 3).length, g.n]
    case 'world': {
      const w = worlds[g.world]
      const won = p.stars.slice(w.first, w.last + 1).filter(s => (s ?? 0) > 0).length
      return [won, w.last - w.first + 1]
    }
    case 'boss': return [(p.bossStars?.[g.world] ?? 0) > 0 ? 1 : 0, 1]
  }
}
export const goalDone = (g: Goal, c: VillageCtx) => { const [a, b] = goalProgress(g, c); return a >= b }

export type BuildingState = {
  id: BuildingId
  /** 0 = not built yet, otherwise 1..3. Levels are reached in order. */
  level: number
  /** The goal for the next level (null at the top level), with its progress. */
  next: Goal | null
  progress: [number, number] | null
}

/** The whole village: every building's level and what the next level needs. */
export function villageOf(c: VillageCtx): BuildingState[] {
  return BUILDINGS.map(b => {
    let level = 0
    while (level < b.goals.length && goalDone(b.goals[level], c)) level++
    const next = b.goals[level] ?? null
    return { id: b.id, level, next, progress: next ? goalProgress(next, c) : null }
  })
}

export const builtCount = (v: BuildingState[]) => v.filter(b => b.level > 0).length
export const villageComplete = (v: BuildingState[]) => v.every(b => b.level >= MAX_LEVEL)

/** The vikings walking about: Ragnar from the start, the others join as the village grows. */
export const VILLAGERS = [
  { key: 'ragnar', buildings: 0 },
  { key: 'bjorn', buildings: 1 },
  { key: 'ylva', buildings: 3 },
  { key: 'sigrid', buildings: 5 },
  { key: 'danny', buildings: 7 },
] as const
export type VillagerKey = (typeof VILLAGERS)[number]['key']
export const villagersFor = (v: BuildingState[]): VillagerKey[] => VILLAGERS.filter(x => builtCount(v) >= x.buildings).map(x => x.key)

// ---------------------------------------------------------------- what has been shown

/** Building levels the player has been shown ("Byn växer!"), by building. */
export type Seen = Partial<Record<BuildingId, number>>

/** Levels reached that the player has not been shown yet, in building order. */
export function unseen(v: BuildingState[], seen: Seen): { id: BuildingId; level: number }[] {
  return v.filter(b => b.level > (seen[b.id] ?? 0)).map(b => ({ id: b.id, level: b.level }))
}
/** Mark the whole village as shown. */
export const seeAll = (v: BuildingState[]): Seen => Object.fromEntries(v.map(b => [b.id, b.level]))

/** Levels that went up between two village states (for the toast after a win). */
export function grown(before: BuildingState[], after: BuildingState[]): { id: BuildingId; level: number }[] {
  return after.filter(b => b.level > (before.find(x => x.id === b.id)?.level ?? 0)).map(b => ({ id: b.id, level: b.level }))
}

export const VILLAGE_KEY = 'viking-loot-0.8-village'
const IDS = new Set<string>(BUILDINGS.map(b => b.id))

export function parseSeen(raw: string | null): Seen {
  const s: Seen = {}
  try {
    const d = raw ? JSON.parse(raw) : null
    const src = d && typeof d === 'object' ? d.seen : null
    if (src && typeof src === 'object') {
      for (const [k, v] of Object.entries(src)) {
        if (IDS.has(k) && Number.isInteger(v)) s[k as BuildingId] = Math.max(0, Math.min(MAX_LEVEL, v as number))
      }
    }
  } catch { /* corrupt – nothing seen */ }
  return s
}
export function loadSeen(): Seen {
  try { return parseSeen(localStorage.getItem(VILLAGE_KEY)) } catch { return {} }
}
export function saveSeen(s: Seen) {
  try { localStorage.setItem(VILLAGE_KEY, JSON.stringify({ seen: s })) } catch { /* private mode */ }
}
