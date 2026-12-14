// Vikingabyn (0.8): a village that grows by itself as the player reaches milestones. Pure meta –
// nothing is spent and nothing changes the rules. The village is worked out from what the game
// already stores (statistics, stars, bosses, crowns and runes); the only thing saved is which
// building levels the player has already been shown.
// 0.9: Dvärgporten, keepsakes from events and bosses, event decorations, day and night by the phone's
// clock, villagers with something to say, and a feast on the day a building is finished.
import { levels, worlds } from './levels.ts'
import { bosses } from './bosses.ts'
import { EVENTS, EVENT_NAMES, activeEvent, eventDaysLeft, eventRings, type EventId, type DecorId } from './events.ts'
import type { ModeProgress } from './modes.ts'
import type { Progress } from './progress.ts'
import type { Stats } from './achievements.ts'
// achievements.ts imports this module too, so only functions are used from it (at call time).
import { totalStars, unlockedShips } from './achievements.ts'
import type { QuestProgress } from './quests.ts'
import { heroWorldDone, heroOpen, worldCrowns } from './hero.ts'

export type BuildingId = 'longhouse' | 'harbour' | 'smithy' | 'meadhall' | 'runestone' | 'temple' | 'shipwright' | 'jarl' | 'statue' | 'dwarfgate'

/** One milestone. `world`: every level of that world won; `boss`: that world's boss beaten. */
export type Goal =
  | { kind: 'loot' | 'stars' | 'runes' | 'ships' | 'bosses' | 'heroWorlds' | 'daily' | 'kegs' | 'gold'; n: number }
  | { kind: 'world' | 'boss' | 'heroWorld'; world: number } // heroWorld (0.9): every crown of that world in Hjältemod

export type Building = { id: BuildingId; icon: string; name: string; text: string; goals: Goal[] }

/** The ten buildings (Dvärgporten 0.9), each with 1–3 levels (one goal per level, reached in order). */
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
  {
    id: 'dwarfgate', icon: '⛏️', name: 'Dvärgporten', text: 'En port in i berget, där dvärgarna från Svartalfheim kommer och handlar.',
    goals: [{ kind: 'world', world: 7 }, { kind: 'boss', world: 7 }, { kind: 'heroWorld', world: 7 }],
  },
]
export const MAX_LEVEL = 3

/** What the village is worked out from. */
export type VillageCtx = {
  stats: Pick<Stats, 'lootTaken' | 'dailyWins' | 'kegsBlown'>; progress: Progress; quests?: Pick<QuestProgress, 'runes'>
  /** 0.9: the event results (year rings give keepsakes). */
  modes?: Pick<ModeProgress, 'events'>
}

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
    case 'heroWorld': return worldCrowns(p.heroCrowns ?? [], g.world)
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
/** 0.9: a dwarf moves in when Dvärgporten is built. */
export const VILLAGERS: { key: 'ragnar' | 'bjorn' | 'ylva' | 'sigrid' | 'danny' | 'dwarf'; buildings: number; needs?: BuildingId }[] = [
  { key: 'ragnar', buildings: 0 },
  { key: 'bjorn', buildings: 1 },
  { key: 'ylva', buildings: 3 },
  { key: 'sigrid', buildings: 5 },
  { key: 'danny', buildings: 7 },
  { key: 'dwarf', buildings: 0, needs: 'dwarfgate' },
]
export type VillagerKey = (typeof VILLAGERS)[number]['key']
export const villagersFor = (v: BuildingState[]): VillagerKey[] =>
  VILLAGERS.filter(x => builtCount(v) >= x.buildings && (!x.needs || (v.find(b => b.id === x.needs)?.level ?? 0) > 0)).map(x => x.key)

// ---------------------------------------------------------------- keepsakes (0.9)

export type KeepsakeId = `shield-${EventId}` | 'bauta' | 'anvil' | 'dragonbanner'
export type Keepsake = { id: KeepsakeId; icon: string; name: string; text: string }
const EVENT_SHIELD_NAMES: Record<EventId, string> = { midvinterblot: 'Midvinterskölden', varblot: 'Vårskölden', midsommar: 'Midsommarskölden', alvablot: 'Alvaskölden' }
/** Things left in the village by cleared events (a shield each, by the longhouse) and by some deeds. */
export const KEEPSAKES: Keepsake[] = [
  ...EVENTS.map((e): Keepsake => ({ id: `shield-${e.id}`, icon: e.icon, name: EVENT_SHIELD_NAMES[e.id], text: `Hänger vid långhuset sedan ni klarade ${EVENT_NAMES[e.id]}.` })),
  { id: 'bauta', icon: '🪨', name: 'Bautastenen', text: 'Rest vid runstenen för den som klarat samma händelse två år.' },
  { id: 'anvil', icon: '⚒️', name: 'Brokks städ', text: 'Dvärgsmeden lämnade sitt städ vid smedjan när han bugade.' },
  { id: 'dragonbanner', icon: '🐉', name: 'Drakbaneret', text: 'Vajar över byn sedan alla åtta bossar är besegrade.' },
]
export function keepsakesOf(c: VillageCtx): KeepsakeId[] {
  const out: KeepsakeId[] = []
  const rings = EVENTS.map(e => (c.modes ? eventRings(c.modes, e.id).length : 0))
  EVENTS.forEach((e, i) => { if (rings[i] > 0) out.push(`shield-${e.id}`) })
  if (rings.some(n => n >= 2)) out.push('bauta')
  const beaten = (w: number) => (c.progress.bossStars?.[w] ?? 0) > 0
  if (beaten(7)) out.push('anvil')
  if (bosses.every(b => beaten(b.world))) out.push('dragonbanner')
  return out
}

// ---------------------------------------------------------------- decorations, day and night (0.9)

/** The running event's decoration, set up on the square while it lasts. */
export const villageDecor = (date: Date, forced?: string | null): DecorId | null => activeEvent(date, forced)?.decor ?? null

export type DayTime = 'day' | 'evening' | 'night'
/** By the phone's clock: evening from 18, night from 21 until 6 in the morning. */
export function dayTime(date: Date): DayTime {
  const h = date.getHours()
  return h < 6 || h >= 21 ? 'night' : h >= 18 ? 'evening' : 'day'
}

// ---------------------------------------------------------------- the seasons (0.9)

export type Season = 'jul' | 'winter' | 'spring' | 'summer' | 'autumn'
/** The season by the phone's date: Christmas 1 Dec–6 Jan, winter to the end of February, then spring,
 *  summer (June–August) and autumn (September–November). */
export function seasonOf(date: Date): Season {
  const m = date.getMonth() + 1, d = date.getDate()
  if (m === 12 || (m === 1 && d <= 6)) return 'jul'
  if (m <= 2) return 'winter'
  if (m <= 5) return 'spring'
  if (m <= 8) return 'summer'
  return 'autumn'
}
/** What the season shows in the village: a ground variant, its extras and what falls from the sky. */
export const SEASON_LOOK: Record<Season, { icon: string; ground: 'winter' | 'autumn' | null; extras: string[]; falling: 'snow' | 'leaves' | null }> = {
  jul: { icon: '🎄', ground: 'winter', extras: ['season-julgran'], falling: 'snow' },
  winter: { icon: '❄️', ground: 'winter', extras: ['season-snowman'], falling: 'snow' },
  spring: { icon: '🌼', ground: null, extras: ['season-spring-left', 'season-spring-right'], falling: null },
  summer: { icon: '☀️', ground: null, extras: ['season-summer-left', 'season-summer-right', 'season-haystack'], falling: null },
  autumn: { icon: '🍂', ground: 'autumn', extras: ['season-leaves-left', 'season-leaves-right', 'season-apples'], falling: 'leaves' },
}

// ---------------------------------------------------------------- what the villagers say (0.9)

/** A line, as a text key plus what goes in it; the app turns ids into names. */
export type VillagerLine = { key: string; n?: number; building?: BuildingId; world?: number; event?: EventId }

/** The days until an event starts next (0 while it runs). */
function daysUntil(e: (typeof EVENTS)[number], date: Date): number {
  for (let d = 0; d < 370; d++) {
    const x = new Date(date.getFullYear(), date.getMonth(), date.getDate() + d, 12)
    if (activeEvent(x)?.id === e.id) return d
  }
  return 999
}

/** Everything a villager can say right now, in order; tapping again moves to the next line. */
export function villagerLines(key: VillagerKey, c: VillageCtx, date: Date): VillagerLine[] {
  const v = villageOf(c)
  const p = c.progress
  const beaten = (w: number) => (p.bossStars?.[w] ?? 0) > 0
  switch (key) {
    case 'ragnar': {
      if (villageComplete(v)) return [{ key: 'vline.ragnar.done' }, { key: 'vline.ragnar.hello' }]
      // the building closest to its next level (counted goals only)
      const near = v.filter(b => b.next && b.progress && !['world', 'boss', 'heroWorld'].includes(b.next.kind))
        .sort((a, b) => b.progress![0] / b.progress![1] - a.progress![0] / a.progress![1])[0]
      const lines: VillagerLine[] = []
      if (near) lines.push({ key: `vline.ragnar.goal.${near.next!.kind}`, building: near.id, n: Math.max(1, near.progress![1] - near.progress![0]) })
      const world = v.find(b => b.next && ['world', 'boss', 'heroWorld'].includes(b.next.kind))
      if (world) lines.push({ key: `vline.ragnar.goal.${world.next!.kind}`, building: world.id, world: (world.next as { world: number }).world })
      lines.push({ key: 'vline.ragnar.hello' })
      return lines
    }
    case 'bjorn': {
      const next = bosses.find(b => !beaten(b.world))
      return [next ? { key: 'vline.bjorn.boss', world: next.world } : { key: 'vline.bjorn.allBosses' }, { key: 'vline.bjorn.mead' }]
    }
    case 'ylva': {
      const now = activeEvent(date)
      const rings = c.modes ? EVENTS.reduce((n, e) => n + eventRings(c.modes!, e.id).length, 0) : 0
      const lines: VillagerLine[] = []
      if (now) lines.push({ key: 'vline.ylva.event', event: now.id, n: eventDaysLeft(now, date) })
      else {
        const soon = [...EVENTS].sort((a, b) => daysUntil(a, date) - daysUntil(b, date))[0]
        lines.push({ key: 'vline.ylva.next', event: soon.id, n: daysUntil(soon, date) })
      }
      if (rings) lines.push({ key: 'vline.ylva.rings', n: rings })
      lines.push({ key: 'vline.ylva.dance' })
      return lines
    }
    case 'sigrid': {
      const open = worlds.findIndex((_, w) => heroOpen(p, w) && !heroWorldDone(p.heroCrowns ?? [], w))
      const lines: VillagerLine[] = []
      if (open >= 0) lines.push({ key: 'vline.sigrid.hero', world: open })
      else if (!beaten(0)) lines.push({ key: 'vline.sigrid.scout' })
      lines.push({ key: 'vline.sigrid.stars', n: totalStars(p) })
      return lines
    }
    case 'danny': return [{ key: 'vline.danny.1' }, { key: 'vline.danny.2' }, { key: 'vline.danny.3' }]
    case 'dwarf': {
      const gold = p.stars.slice(0, levels.length).filter(s => (s ?? 0) >= 3).length
      return [{ key: 'vline.dwarf.gate' }, { key: 'vline.dwarf.gold', n: gold }]
    }
  }
}

// ---------------------------------------------------------------- the feast (0.9)

/** A feast is held the day a building reaches its top level, or the whole village is finished. */
export function feastStarts(before: BuildingState[], after: BuildingState[]): boolean {
  return grown(before, after).some(g => g.level >= MAX_LEVEL) || (!villageComplete(before) && villageComplete(after))
}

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
/** 0.9: the day of the village feast ('YYYY-MM-DD'), kept next to `seen`. */
export function parseFeast(raw: string | null): string | null {
  try {
    const d = raw ? JSON.parse(raw) : null
    return d && typeof d.feast === 'string' && /^\d{4}-\d\d-\d\d$/.test(d.feast) ? d.feast : null
  } catch { return null }
}
const readRaw = () => { try { return localStorage.getItem(VILLAGE_KEY) } catch { return null } }
export const loadFeast = () => parseFeast(readRaw())
export function saveSeen(s: Seen) {
  const feast = loadFeast()
  try { localStorage.setItem(VILLAGE_KEY, JSON.stringify(feast ? { seen: s, feast } : { seen: s })) } catch { /* private mode */ }
}
export function saveFeast(day: string) {
  try { localStorage.setItem(VILLAGE_KEY, JSON.stringify({ seen: parseSeen(readRaw()), feast: day })) } catch { /* private mode */ }
}
