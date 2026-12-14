// The events (0.6): time-limited raids through the year, decided by the phone's own date so they
// work offline. Each event has five generated islands and a boss (0.9; a handmade finale before), and gives a
// relic, a sail and an achievement. Every year an event is cleared gives a year ring (0.9), counted from the
// results already saved. In development an event can be forced with `?event=<id>`.
import { generateWithFallback, heights, evenHits, withMechanic, pickMechanics, mechanicsForTier, eventDone, EVENT_ISLANDS, type Tier, type ModeProgress } from './modes.ts'
import { hashString, rng, toLevel, type Spec } from './generator.ts'
import { stacks, WILD, SCOUT, type Level } from './levels.ts'
import type { Mechanic } from './intros.ts'

export type EventId = 'midvinterblot' | 'varblot' | 'midsommar' | 'alvablot'
export type DecorId = 'julbock' | 'bjorkris' | 'majstang' | 'lyktor'
/** 0.9: the event bosses, one per event, on the event's last island. */
export type EventBossId = 'julbocken' | 'varfrosten' | 'nacken' | 'alvkungen'
export type EventBoss = { id: EventBossId; icon: string; level: Level }
export type RaidEvent = {
  id: EventId
  icon: string
  /** First and last day, 'MM-DD'. A range may run over new year (Midvinterblot). */
  from: string
  to: string
  /** The mechanics the generated islands lean on (only those the player already knows are used). */
  theme: Mechanic[]
  decor: DecorId
  island: 'grass' | 'snow'
  mist?: boolean
  /** Given once when every island is won (cosmetics.ts / relics.ts). */
  rewards: string[]
  /** 0.9: the boss on the last island (it took the place of the handmade finale, so old results still count). */
  boss: EventBoss
}

const R = 'red', B = 'blue', Y = 'yellow'

/** Swedish names (English in i18n, `event.<id>`). */
export const EVENT_NAMES: Record<EventId, string> = { midvinterblot: 'Midvinterblot', varblot: 'Vårblot', midsommar: 'Midsommar', alvablot: 'Alvablot' }

export const EVENTS: RaidEvent[] = [
  {
    id: 'midvinterblot', icon: '🐐', from: '12-01', to: '01-06', theme: ['ice', 'key'], decor: 'julbock', island: 'snow',
    rewards: ['relic-julbock', 'sail-midvinter'],
    boss: {
      id: 'julbocken', icon: '🐐',
      level: {
        name: 'Julbocken',
        par: 3,
        hint: 'Bocken river ner snö från taken var tredje drag, och isen smälter långsamt. Räkna dragen – och glöm inte nyckeln till kistan.',
        queue: [R, R, Y, Y, B, Y, Y, B, B],
        avalanche: 3,
        loot: stacks(['yyyy', 'b!byr', 'y~7#bbbr', 'ry~6b~7yr']),
      },
    },
  },
  {
    id: 'varblot', icon: '🌿', from: '03-01', to: '04-30', theme: ['house', 'hidden'], decor: 'bjorkris', island: 'grass',
    rewards: ['relic-varkvist', 'sail-var'],
    boss: {
      id: 'varfrosten', icon: '❄️',
      level: {
        name: 'Vårfrosten',
        par: 2,
        hint: 'Frosten har lagt is under löven, och husen är stängda. Vänta in tövädret innan du skickar fel viking.',
        queue: [B, R, B, R, R, Y, B, Y, Y, B],
        loot: stacks(['?y?b?Yy', '?r?y?~6b?rb', '?r?b?bb', '?R?r?b?y~3b']),
      },
    },
  },
  {
    id: 'midsommar', icon: '🌸', from: '06-01', to: '06-30', theme: ['wild', 'house', 'stone'], decor: 'majstang', island: 'grass',
    rewards: ['relic-krans', 'sail-midsommar'],
    boss: {
      id: 'nacken', icon: '🎻',
      level: {
        name: 'Näcken',
        par: 2,
        hint: 'Näcken spelar så att vattnet stiger och sjunker. Ylva dansar efter fiolen, och husen kräver två hugg.',
        queue: [Y, WILD, R, B, B, B, B, R, R],
        loot: stacks(['rbrrs', 'ybby', '≈rbrBb', 'bbrb']),
      },
    },
  },
  {
    id: 'alvablot', icon: '🏮', from: '10-01', to: '11-30', theme: ['hidden', 'scout', 'raven'], decor: 'lyktor', island: 'grass', mist: true,
    rewards: ['relic-lykta', 'sail-alva'],
    boss: {
      id: 'alvkungen', icon: '👑',
      level: {
        name: 'Alvkungen',
        par: 2,
        hint: 'Alvkungen gömmer allt i dimman, och irrblossen skiftar färg för varje drag. Korpen kommer var fjärde drag – låt Sigrid spana.',
        queue: [B, Y, SCOUT, R, R, Y, R, Y, Y, B, B],
        raven: 4,
        loot: stacks(['?y?yb/r?yy', '?r?b?yb', 'y/b?r?y?yb', '?r?r?bb']),
      },
    },
  },
]

const md = (d: Date) => `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const inRange = (day: string, from: string, to: string) => (from <= to ? day >= from && day <= to : day >= from || day <= to)

/** The event running on a date, or the forced one (development). */
export function activeEvent(date: Date, forced?: string | null): RaidEvent | null {
  if (forced) return EVENTS.find(e => e.id === forced) ?? null
  const day = md(date)
  return EVENTS.find(e => inRange(day, e.from, e.to)) ?? null
}
/** The year an event season belongs to: Midvinterblot in January still counts as last December's. */
export function eventYear(e: RaidEvent, date: Date): number {
  return e.from > e.to && md(date) <= e.to ? date.getFullYear() - 1 : date.getFullYear()
}
export const eventKey = (e: RaidEvent, year: number) => `${e.id}-${year}`
/** Days left of the event, today included. */
export function eventDaysLeft(e: RaidEvent, date: Date): number {
  const [m, d] = e.to.split('-').map(Number)
  const endYear = e.from > e.to && md(date) > e.to ? date.getFullYear() + 1 : date.getFullYear()
  const end = Date.UTC(endYear, m - 1, d)
  const today = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
  return Math.max(1, Math.round((end - today) / 86400000) + 1)
}

/** The five generated islands: from a warm-up to a hard puzzle, with the theme where the player knows it. */
export function eventSpec(e: RaidEvent, index: number, tier: Tier, seed: number): Spec {
  const rand = rng(seed)
  const cols = index < 2 ? 3 : 4
  const hi = index < 1 ? 3 : 4 // at most 4 high, so an island is generated in a few seconds on a phone
  const max = Math.max(0.2, 0.75 - 0.12 * index)
  let spec: Spec = { heights: heights(cols, 3, hi, rand), min: Math.max(0.06, max - 0.3), max }
  const known = mechanicsForTier(tier)
  const theme = e.theme.filter(m => known.includes(m))
  const count = Math.min(3, 1 + Math.floor(index / 2))
  const picked = theme.length ? theme.slice(0, count) : pickMechanics(tier, tier === 0 ? 0 : Math.min(2, count), rand)
  for (const m of picked) spec = withMechanic(spec, m, rand)
  return evenHits(spec, 3, Math.max(hi, 4))
}

/** An island of an event: 0–4 are generated (the same for everyone that year), 5 is the boss. */
export function eventLevel(id: EventId, year: number, index: number, tier: Tier): Level {
  const e = EVENTS.find(x => x.id === id)!
  if (index >= EVENT_ISLANDS - 1) return e.boss.level
  const seed = hashString(`viking-loot event ${id} ${year} island ${index} tier ${tier}`)
  return toLevel(generateWithFallback(s => eventSpec(e, index, tier, s), seed), `${e.id} ${index + 1}`,
    'Händelsens öar är desamma för alla i år. Klara alla sex för händelsens belöningar.')
}

// ---------- year rings (0.9) ----------
/** The years an event was cleared (all six islands), oldest first – one year ring each. Counted from the saved
 *  results (`<id>-<year>`), so no new save is needed and old results give rings too. */
export function eventRings(p: Pick<ModeProgress, 'events'>, id: EventId): number[] {
  return Object.keys(p.events)
    .map(k => /^([a-z]+)-(\d{4})$/.exec(k))
    .filter((m): m is RegExpExecArray => !!m && m[1] === id && eventDone(p, m[0]))
    .map(m => Number(m[2]))
    .sort((a, b) => a - b)
}
/** Every year ring, per event. */
export const allRings = (p: Pick<ModeProgress, 'events'>) => Object.fromEntries(EVENTS.map(e => [e.id, eventRings(p, e.id)])) as Record<EventId, number[]>
/** The event a cosmetic or relic comes from, if any (its year rings are shown on it in the shipyard). */
export const eventOfReward = (id: string) => EVENTS.find(e => e.rewards.includes(id)) ?? null
