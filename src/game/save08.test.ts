// 0.8.0: a finished 0.7 save (all four storage keys) loads in 0.8 and opens what is new.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseProgress, bossUnlocked, recordWin } from './progress.ts'
import { parseMeta, migrate } from './achievements.ts'
import { parseModes } from './modes.ts'
import { parseQuests } from './quests.ts'
import { heroOpen, anyHeroOpen } from './hero.ts'
import { villageOf, parseSeen, unseen, builtCount } from './village.ts'
import { levels, worlds } from './levels.ts'

// 0.7 had 72 levels and six bosses, no hero crowns, no quest "hero" flag and no village.
const old = {
  progress: JSON.stringify({
    unlocked: 71, stars: Array.from({ length: 72 }, (_, i) => (i % 4 === 0 ? 2 : 3)), seenIntros: ['house', 'ice'],
    bossStars: [3, 3, 2, 3, 3, 1], seenStory: ['start', 'finale-5'],
  }),
  meta: JSON.stringify({
    stats: { raidsWon: 140, lootTaken: 1650, perfectRaids: 60, chestsOpened: 30, cleanWins: 40, dailyWins: 12, kegsBlown: 31 },
    unlocked: { 'loot-100': '2026-12-01' }, ship: 'ormen', migrated: true, sail: 'sail-red', shields: 'shields-gold', owned: ['sail-red'],
  }),
  modes: null,
  quests: JSON.stringify({ day: '2026-12-07', tier: 5, counts: [1, 0, 0], done: [true, false, false], runes: 64, opened: 4, full: { last: '2026-12-07', streak: 3, best: 5 } }),
}

test('a finished 0.7 save opens Jotunheim and keeps everything it had', () => {
  const p = parseProgress(old.progress, null)
  assert.ok(levels.length >= 84)
  assert.equal(p.unlocked, 72, 'Jotunheim\'s first level (73) is open')
  assert.deepEqual(p.heroCrowns, [], 'no crowns yet')
  assert.deepEqual(p.bossStars, [3, 3, 2, 3, 3, 1])
  assert.ok(!bossUnlocked(p, 83), 'Trym waits for level 84')
  assert.equal(recordWin(p, 72, 3, levels.length).unlocked, 73)

  const meta = parseMeta(old.meta)
  assert.equal(meta.stats.lootTaken, 1650)
  assert.equal(meta.ship, 'ormen')
  assert.equal(meta.unlocked['loot-100'], '2026-12-01')
  assert.equal(migrate(meta, p, parseModes(old.modes)), meta, 'a migrated save is not counted twice')

  const q = parseQuests(old.quests)
  assert.equal(q.hero, false)
  assert.equal(q.runes, 64)
  assert.equal(q.opened, 4)
})

test('Hjältemod is open in the six old worlds, not yet in Jotunheim', () => {
  const p = parseProgress(old.progress, null)
  assert.ok(worlds.length >= 7)
  assert.deepEqual(worlds.map((_, w) => heroOpen(p, w)).slice(0, 7), [true, true, true, true, true, true, false])
  assert.ok(anyHeroOpen(p))
})

test('the village of a 0.7 player is built at once and shown on the first visit', () => {
  const p = parseProgress(old.progress, null)
  const meta = parseMeta(old.meta)
  const v = villageOf({ stats: meta.stats, progress: p, quests: parseQuests(old.quests) })
  const level = Object.fromEntries(v.map(b => [b.id, b.level]))
  assert.equal(level.longhouse, 3, '1650 loot')
  assert.equal(level.harbour, 3, 'Kusten, Fjordarna and 12 daily wins')
  assert.equal(level.smithy, 3, 'Isriket, Muspelheim and 31 kegs')
  assert.equal(level.runestone, 2, '64 runes')
  assert.equal(level.temple, 2, 'Asgård and Niflheim; Trym is still missing for all bosses')
  assert.equal(level.jarl, 0, 'Jotunheim is new')
  assert.equal(level.statue, 0, 'no hero crowns')
  assert.ok(builtCount(v) >= 6)
  const seen = parseSeen(null)
  const fresh = unseen(v, seen)
  assert.equal(fresh.length, v.filter(b => b.level > 0).length, 'every built building is new to the player')
})
