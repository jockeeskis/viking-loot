// Daily quests and the treasure chest (0.7). Pure rules plus small storage helpers.
// Three quests a day, the same for everyone on the same tier that day (seeded on the date like Dagens räd).
// Every finished quest gives a rune; every tenth rune opens Skattkistan, which gives the next item of
// CHEST_POOL through grant() in cosmetics.ts. No shop and nothing to spend.
import { hashString, rng, shuffle } from './generator.ts'
import { mechanicsForTier, previousDay, type Tier } from './modes.ts'
import type { Mechanic } from './intros.ts'
import type { RaidResult } from './achievements.ts'

export type QuestKind = 'wins' | 'perfect' | 'noWait' | 'loot' | 'daily' | 'clean' | 'endless' | 'mechanic' | 'gold' | 'hero'
export type Quest = { kind: QuestKind; n: number; mechanic?: Mechanic }
export const QUEST_ICONS: Record<QuestKind, string> = {
  wins: '🪓', perfect: '⭐', noWait: '⛵', loot: '💰', daily: '📅', clean: '🧠', endless: '♾️', mechanic: '🧩', gold: '🪙', hero: '👑',
}
export const QUESTS_PER_DAY = 3
export const RUNES_PER_CHEST = 10

/** What a won raid counts for: the RaidResult the statistics already get, plus a little more. */
export type QuestWin = Pick<RaidResult, 'mode' | 'stars' | 'loot' | 'usedUndo' | 'usedHint'> & {
  waits: number
  gold: number
  mechanics: Mechanic[]
}

/** Today's three quests for a tier: three different kinds, only kinds the player's tier can do.
 * 0.8: with Hjältemod open (`hero`), a hero win can be asked for too. */
export function questsFor(day: string, tier: Tier, hero = false): Quest[] {
  const rand = rng(hashString(`viking-loot quests ${day} tier ${tier}`))
  const kinds: QuestKind[] = ['wins', 'perfect', 'noWait', 'loot', 'daily', 'clean', 'endless']
  if (tier >= 1) kinds.push('mechanic')
  if (tier >= 4) kinds.push('gold')
  if (hero) kinds.push('hero')
  return shuffle(kinds, rand).slice(0, QUESTS_PER_DAY).map((kind): Quest => {
    switch (kind) {
      case 'wins': return { kind, n: 2 + Math.floor(rand() * 3) }
      case 'loot': return { kind, n: 20 + 5 * Math.floor(rand() * 5) }
      case 'endless': return { kind, n: 2 + Math.floor(rand() * 2) }
      case 'gold': return { kind, n: 2 + Math.floor(rand() * 2) }
      case 'mechanic': {
        const pool = mechanicsForTier(tier)
        return { kind, n: 1, mechanic: pool[Math.floor(rand() * pool.length)] }
      }
      default: return { kind, n: 1 }
    }
  })
}

/** How much a won raid moves one quest. */
export function questStep(q: Quest, w: QuestWin): number {
  switch (q.kind) {
    case 'wins': return 1
    case 'perfect': return w.stars >= 3 ? 1 : 0
    case 'noWait': return w.waits === 0 ? 1 : 0
    case 'loot': return w.loot
    case 'daily': return w.mode === 'daily' ? 1 : 0
    case 'clean': return !w.usedUndo && !w.usedHint ? 1 : 0
    case 'endless': return w.mode === 'endless' ? 1 : 0
    case 'mechanic': return q.mechanic && w.mechanics.includes(q.mechanic) ? 1 : 0
    case 'gold': return w.gold
    case 'hero': return w.mode === 'hero' && w.stars >= 3 ? 1 : 0
  }
}

export type QuestProgress = {
  day: string // the day the counts belong to ('' before the first day)
  tier: Tier // the tier the day's quests were chosen for (kept all day)
  hero: boolean // 0.8: whether Hjältemod was open when the day's quests were chosen (kept all day)
  counts: number[]
  done: boolean[]
  runes: number // every rune ever earned
  opened: number // chests opened so far
  /** Days with all three quests done: the last one, the current run and the best run. */
  full: { last: string | null; streak: number; best: number }
}
export const emptyQuests = (): QuestProgress => ({
  day: '', tier: 0, hero: false, counts: [0, 0, 0], done: [false, false, false], runes: 0, opened: 0, full: { last: null, streak: 0, best: 0 },
})

/** Start the day: a new day gets fresh counts and quests for the current tier; the same day keeps its own. */
export function startDay(qp: QuestProgress, day: string, tier: Tier, hero = false): QuestProgress {
  if (qp.day === day) return qp
  return { ...qp, day, tier, hero, counts: [0, 0, 0], done: [false, false, false] }
}
export const todaysQuests = (qp: QuestProgress) => questsFor(qp.day, qp.tier, qp.hero)

/** Record a won raid. Returns the new progress, the quests that were just finished and how many chests just opened. */
export function recordQuestWin(qp0: QuestProgress, day: string, tier: Tier, w: QuestWin, hero = false): { qp: QuestProgress; finished: number[]; chests: number } {
  const qp = startDay(qp0, day, tier, hero)
  const quests = todaysQuests(qp)
  const counts = [...qp.counts]
  const done = [...qp.done]
  const finished: number[] = []
  quests.forEach((q, i) => {
    if (done[i]) return
    counts[i] = Math.min(q.n, counts[i] + questStep(q, w))
    if (counts[i] >= q.n) { done[i] = true; finished.push(i) }
  })
  const runes = qp.runes + finished.length
  let full = qp.full
  if (finished.length && done.every(Boolean)) {
    const streak = full.last === previousDay(day) ? full.streak + 1 : 1
    full = { last: day, streak, best: Math.max(full.best, streak) }
  }
  const opened = Math.floor(runes / RUNES_PER_CHEST)
  return { qp: { ...qp, counts, done, runes, opened, full }, finished, chests: opened - qp.opened }
}

/** Skattkistan's pool, given in this order (one item per chest). */
export const CHEST_POOL = [
  'sail-runor', 'relic-solsten', 'shields-runor', 'relic-bagare', 'sail-nattsol', 'relic-runring', 'shields-ek', 'relic-kistnyckel',
]
/** What the chests number `from` up to `to` (exclusive) give; past the end of the pool a chest is empty. */
export const chestItems = (from: number, to: number) => CHEST_POOL.slice(from, to)
/** Runes towards the next chest, e.g. 7 of 10. */
export const runesToChest = (qp: QuestProgress) => qp.runes % RUNES_PER_CHEST

// ---------------------------------------------------------------- storage

export const QUESTS_KEY = 'viking-loot-0.7-quests'
const nonNeg = (v: unknown) => (Number.isInteger(v) && (v as number) > 0 ? (v as number) : 0)
const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v)

export function parseQuests(raw: string | null): QuestProgress {
  const q = emptyQuests()
  try {
    const d = raw ? JSON.parse(raw) : null
    if (!d || typeof d !== 'object') return q
    if (isDay(d.day)) q.day = d.day
    if ([0, 1, 2, 3, 4, 5, 6, 7].includes(d.tier)) q.tier = d.tier
    q.hero = d.hero === true
    if (Array.isArray(d.counts)) q.counts = [0, 1, 2].map(i => nonNeg(d.counts[i]))
    if (Array.isArray(d.done)) q.done = [0, 1, 2].map(i => d.done[i] === true)
    q.runes = nonNeg(d.runes)
    // A chest is never opened without its runes.
    q.opened = Math.min(nonNeg(d.opened), Math.floor(q.runes / RUNES_PER_CHEST))
    if (d.full && typeof d.full === 'object') {
      q.full = { last: isDay(d.full.last) ? d.full.last : null, streak: nonNeg(d.full.streak), best: nonNeg(d.full.best) }
      q.full.best = Math.max(q.full.best, q.full.streak)
    }
  } catch { /* corrupt data – start over */ }
  return q
}
export function loadQuests(): QuestProgress {
  try { return parseQuests(localStorage.getItem(QUESTS_KEY)) } catch { return emptyQuests() }
}
export function saveQuests(q: QuestProgress) {
  try { localStorage.setItem(QUESTS_KEY, JSON.stringify(q)) } catch { /* private mode */ }
}
