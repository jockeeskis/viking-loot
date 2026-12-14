// 0.8 phase 6: Vikingabyn – worked out from the statistics, tolerant of old saves, nothing spent.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  BUILDINGS, MAX_LEVEL, villageOf, goalProgress, builtCount, villageComplete, villagersFor, unseen, seeAll, grown, parseSeen,
  type VillageCtx,
} from './village.ts'
import { emptyProgress, parseProgress, type Progress } from './progress.ts'
import { emptyStats, SHIPS, ACHIEVEMENTS, newlyEarned, emptyMeta } from './achievements.ts'
import { emptyModes } from './modes.ts'
import { levels, worlds } from './levels.ts'
import { bosses } from './bosses.ts'
import { DATA_EN } from './i18n.ts'

const ctx = (over: { stats?: Partial<VillageCtx['stats']>; progress?: Partial<Progress>; runes?: number } = {}): VillageCtx => ({
  stats: { ...emptyStats(), ...over.stats },
  progress: { ...emptyProgress(), ...over.progress },
  quests: { runes: over.runes ?? 0 },
})
const level = (c: VillageCtx, id: string) => villageOf(c).find(b => b.id === id)!.level
const allWon = (stars = 1) => Array.from({ length: levels.length }, () => stars)

test('nine buildings with 1–3 levels, unique ids and English texts', () => {
  assert.equal(BUILDINGS.length, 9)
  assert.equal(new Set(BUILDINGS.map(b => b.id)).size, BUILDINGS.length)
  for (const b of BUILDINGS) {
    assert.ok(b.goals.length >= 1 && b.goals.length <= MAX_LEVEL, b.id)
    assert.ok(b.name && b.text && b.icon)
    for (const f of ['name', 'text']) assert.ok(DATA_EN[`bld.${b.id}.${f}`], `bld.${b.id}.${f}`)
  }
  // 0.9: the goals keep 0.8's numbers, so new ships, bosses and levels never take a built level away.
  assert.deepEqual(BUILDINGS.find(b => b.id === 'shipwright')!.goals.at(-1), { kind: 'ships', n: 8 })
  assert.ok(SHIPS.length >= 8)
  assert.deepEqual(BUILDINGS.find(b => b.id === 'temple')!.goals.at(-1), { kind: 'bosses', n: 7 })
  assert.deepEqual(BUILDINGS.find(b => b.id === 'jarl')!.goals.at(-1), { kind: 'gold', n: 84 })
})

test('a fresh start has an empty village with Ragnar alone', () => {
  const v = villageOf(ctx())
  assert.equal(builtCount(v), 0)
  for (const b of v) {
    assert.equal(b.level, 0)
    assert.ok(b.next && b.progress, `${b.id} shows its first goal`)
    assert.equal(b.progress![0], b.id === 'shipwright' ? 1 : 0, 'nothing done yet (Ormen is everyone’s first ship)')
  }
  assert.deepEqual(villagersFor(v), ['ragnar'])
})

test('the first level of each building follows the plan’s milestones', () => {
  assert.equal(level(ctx({ stats: { lootTaken: 49 } }), 'longhouse'), 0)
  assert.equal(level(ctx({ stats: { lootTaken: 50 } }), 'longhouse'), 1)
  const coast = Array.from({ length: 12 }, () => 1)
  assert.equal(level(ctx({ progress: { stars: coast.slice(0, 11) } }), 'harbour'), 0)
  assert.equal(level(ctx({ progress: { stars: coast } }), 'harbour'), 1)
  const toIce = Array.from({ length: worlds[2].last + 1 }, () => 1)
  assert.equal(level(ctx({ progress: { stars: toIce } }), 'smithy'), 1, 'Isriket done builds the smithy')
  assert.equal(level(ctx({ progress: { stars: allWon(3).slice(0, 33), bossStars: [1] } }), 'meadhall'), 1, '99 + 1 = 100 stars')
  assert.equal(level(ctx({ progress: { stars: allWon(3).slice(0, 33) } }), 'meadhall'), 0, '99 stars')
  assert.equal(level(ctx({ runes: 30 }), 'runestone'), 1)
  const toAsgard = Array.from({ length: worlds[4].last + 1 }, () => 1)
  assert.equal(level(ctx({ progress: { stars: toAsgard } }), 'temple'), 1)
  assert.equal(level(ctx({ progress: { stars: allWon(2).slice(0, 65) } }), 'shipwright'), 1, '130 stars give five ships')
  assert.equal(level(ctx({ progress: { stars: allWon() } }), 'jarl'), 1, 'Jotunheim done')
  const coastCrowns = Array.from({ length: 12 }, (_, i) => i)
  assert.equal(level(ctx({ progress: { heroCrowns: coastCrowns.slice(1) } }), 'statue'), 0)
  assert.equal(level(ctx({ progress: { heroCrowns: coastCrowns } }), 'statue'), 1, 'a whole world in Hjältemod')
})

test('levels are reached in order, and the next goal shows its progress', () => {
  const c = ctx({ stats: { lootTaken: 120 } })
  const lh = villageOf(c).find(b => b.id === 'longhouse')!
  assert.equal(lh.level, 1)
  assert.deepEqual(lh.progress, [120, 300])
  // Jotunheim not done, but Trym beaten and all gold – still level 0: levels come in order.
  const stars = allWon(3)
  stars[worlds[6].last] = 0
  assert.equal(level(ctx({ progress: { stars, bossStars: [3, 3, 3, 3, 3, 3, 3] } }), 'jarl'), 0)
  assert.deepEqual(goalProgress({ kind: 'world', world: 6 }, ctx({ progress: { stars } })), [11, 12])
})

test('everything done builds the whole village and brings every villager', () => {
  const c = ctx({
    stats: { lootTaken: 5000, dailyWins: 40, kegsBlown: 99 },
    progress: { stars: allWon(3), bossStars: bosses.map(() => 3), heroCrowns: levels.map((_, i) => i) },
    runes: 150,
  })
  const v = villageOf(c)
  assert.ok(villageComplete(v))
  for (const b of v) assert.equal(b.next, null)
  assert.deepEqual(villagersFor(v), ['ragnar', 'bjorn', 'ylva', 'sigrid', 'danny'])
})

test('old saves: the village is worked out from what they already hold', () => {
  // A 0.7 save (no hero crowns) with the coast won and plenty of loot.
  const p = parseProgress(JSON.stringify({ unlocked: 12, stars: Array.from({ length: 12 }, () => 3), seenIntros: [], bossStars: [2] }), null)
  const v = villageOf({ stats: { ...emptyStats(), lootTaken: 400 }, progress: p })
  assert.equal(v.find(b => b.id === 'longhouse')!.level, 2)
  assert.equal(v.find(b => b.id === 'harbour')!.level, 1)
  assert.equal(v.find(b => b.id === 'runestone')!.level, 0, 'no quests yet – no runes')
  assert.equal(v.find(b => b.id === 'statue')!.level, 0)
  // Older progress objects without the newer lists do not break it.
  const bare = { unlocked: 0, stars: [1], seenIntros: [] } as unknown as Progress
  assert.doesNotThrow(() => villageOf({ stats: emptyStats(), progress: bare }))
})

test('what has been shown: unseen levels, growth after a win, and tolerant storage', () => {
  const before = villageOf(ctx({ stats: { lootTaken: 40 } }))
  const after = villageOf(ctx({ stats: { lootTaken: 60 }, progress: { stars: Array.from({ length: 12 }, () => 1) } }))
  assert.deepEqual(grown(before, after), [{ id: 'longhouse', level: 1 }, { id: 'harbour', level: 1 }])
  assert.deepEqual(grown(after, after), [])
  assert.deepEqual(unseen(after, {}), [{ id: 'longhouse', level: 1 }, { id: 'harbour', level: 1 }])
  const seen = seeAll(after)
  assert.deepEqual(unseen(after, seen), [])
  assert.deepEqual(parseSeen(JSON.stringify({ seen })), { ...seen })
  assert.deepEqual(parseSeen(null), {})
  assert.deepEqual(parseSeen('{bad'), {})
  assert.deepEqual(parseSeen(JSON.stringify({ seen: { longhouse: 9, nope: 1, harbour: 'x', smithy: -2 } })), { longhouse: 3, smithy: 0 })
})

test('the village achievements', () => {
  const ids = (c: VillageCtx) => newlyEarned(emptyMeta(), { ...c, stats: { ...emptyStats(), ...c.stats }, modes: emptyModes(), quests: undefined })
  assert.ok(!ids(ctx({ stats: { lootTaken: 49 } })).includes('village-1'))
  assert.ok(ids(ctx({ stats: { lootTaken: 50 } })).includes('village-1'))
  const all = ACHIEVEMENTS.find(a => a.id === 'village-all')!
  assert.deepEqual(all.progress!({ stats: { ...emptyStats(), lootTaken: 300 }, progress: emptyProgress(), modes: emptyModes() }), [2, 27])
})
