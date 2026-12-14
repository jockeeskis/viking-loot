// 0.8 phase 6: Vikingabyn – worked out from the statistics, tolerant of old saves, nothing spent.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  BUILDINGS, MAX_LEVEL, villageOf, goalProgress, builtCount, villageComplete, villagersFor, unseen, seeAll, grown, parseSeen,
  KEEPSAKES, keepsakesOf, villageDecor, dayTime, villagerLines, feastStarts, parseFeast, VILLAGERS, seasonOf, SEASON_LOOK,
  type VillageCtx,
} from './village.ts'
import { emptyProgress, parseProgress, type Progress } from './progress.ts'
import { emptyStats, SHIPS, ACHIEVEMENTS, newlyEarned, emptyMeta } from './achievements.ts'
import { emptyModes } from './modes.ts'
import { levels, worlds } from './levels.ts'
import { bosses } from './bosses.ts'
import { DATA_EN, SV, EN } from './i18n.ts'
import { MANIFEST } from './assets.generated.ts'

const ctx = (over: { stats?: Partial<VillageCtx['stats']>; progress?: Partial<Progress>; runes?: number } = {}): VillageCtx => ({
  stats: { ...emptyStats(), ...over.stats },
  progress: { ...emptyProgress(), ...over.progress },
  quests: { runes: over.runes ?? 0 },
})
const level = (c: VillageCtx, id: string) => villageOf(c).find(b => b.id === id)!.level
const allWon = (stars = 1) => Array.from({ length: levels.length }, () => stars)

test('ten buildings with 1–3 levels, unique ids and English texts', () => {
  assert.equal(BUILDINGS.length, 10)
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
  assert.deepEqual(villagersFor(v), ['ragnar', 'bjorn', 'ylva', 'sigrid', 'danny', 'dwarf'])
})

// ---------------------------------------------------------------- 0.9

const sv = levels.length
const won = (n: number) => Array.from({ length: n }, () => 1)
test('Dvärgporten: Svartalfheim, then Brokk, then Svartalfheim in Hjältemod – and a dwarf moves in', () => {
  const w7 = worlds[7]
  assert.equal(level(ctx({ progress: { stars: won(w7.last) } }), 'dwarfgate'), 0, 'one level short')
  assert.equal(level(ctx({ progress: { stars: won(sv) } }), 'dwarfgate'), 1)
  const beaten = bosses.map(() => 1)
  assert.equal(level(ctx({ progress: { stars: won(sv), bossStars: beaten } }), 'dwarfgate'), 2)
  const crowns = Array.from({ length: w7.last - w7.first + 1 }, (_, i) => w7.first + i)
  const c = ctx({ progress: { stars: won(sv), bossStars: beaten, heroCrowns: crowns.slice(1) } })
  assert.equal(level(c, 'dwarfgate'), 2)
  assert.deepEqual(goalProgress({ kind: 'heroWorld', world: 7 }, c), [crowns.length - 1, crowns.length])
  assert.equal(level(ctx({ progress: { stars: won(sv), bossStars: beaten, heroCrowns: crowns } }), 'dwarfgate'), 3)
  assert.ok(villagersFor(villageOf(ctx({ progress: { stars: won(sv) } }))).includes('dwarf'))
  assert.ok(!villagersFor(villageOf(ctx({ stats: { lootTaken: 2000 } }))).includes('dwarf'), 'the dwarf needs the gate')
  assert.ok(VILLAGERS.some(v => v.key === 'dwarf'))
  for (const k of VILLAGERS) assert.ok(EN[`vname.${k.key}`] && SV[`vname.${k.key}`], k.key)
})

test('keepsakes: a shield per cleared event, a standing stone for two years, Brokk\'s anvil and the dragon banner', () => {
  const six = [1, 1, 1, 1, 1, 1]
  assert.deepEqual(keepsakesOf(ctx()), [])
  const c = { ...ctx({ progress: { bossStars: [1, 0, 0, 0, 0, 0, 0, 1] } }), modes: { events: { 'midsommar-2026': six, 'midsommar-2027': six, 'alvablot-2026': six, 'varblot-2026': [1, 1] } } }
  assert.deepEqual(keepsakesOf(c), ['shield-midsommar', 'shield-alvablot', 'bauta', 'anvil'])
  const all = { ...ctx({ progress: { bossStars: bosses.map(() => 2) } }), modes: { events: {} } }
  assert.deepEqual(keepsakesOf(all), ['anvil', 'dragonbanner'])
  assert.equal(new Set(KEEPSAKES.map(k => k.id)).size, KEEPSAKES.length)
  for (const k of KEEPSAKES) assert.ok(DATA_EN[`keep.${k.id}.name`] && DATA_EN[`keep.${k.id}.text`], k.id)
  // an old save (no modes) has no keepsakes from events, and nothing breaks
  assert.doesNotThrow(() => keepsakesOf({ stats: emptyStats(), progress: { unlocked: 0, stars: [], seenIntros: [] } as unknown as Progress }))
})

test('decorations follow the events, and day and night follow the clock', () => {
  assert.equal(villageDecor(new Date(2026, 11, 14, 12)), 'julbock')
  assert.equal(villageDecor(new Date(2027, 0, 3, 12)), 'julbock', 'over new year')
  assert.equal(villageDecor(new Date(2026, 5, 20, 12)), 'majstang')
  assert.equal(villageDecor(new Date(2026, 4, 20, 12)), null)
  assert.equal(villageDecor(new Date(2026, 4, 20, 12), 'alvablot'), 'lyktor')
  assert.equal(dayTime(new Date(2026, 11, 14, 5, 59)), 'night')
  assert.equal(dayTime(new Date(2026, 11, 14, 6, 0)), 'day')
  assert.equal(dayTime(new Date(2026, 11, 14, 17, 59)), 'day')
  assert.equal(dayTime(new Date(2026, 11, 14, 18, 0)), 'evening')
  assert.equal(dayTime(new Date(2026, 11, 14, 21, 0)), 'night')
})

test('the villagers say something that fits how far the player has come', () => {
  const day = new Date(2026, 11, 14, 12)
  const keys = (k: Parameters<typeof villagerLines>[0], c: VillageCtx) => villagerLines(k, c, day).map(l => l.key)
  const fresh = ctx()
  assert.equal(villagerLines('ragnar', ctx({ stats: { lootTaken: 290 } }), day)[0].key, 'vline.ragnar.goal.loot')
  assert.deepEqual(villagerLines('ragnar', ctx({ stats: { lootTaken: 290 } }), day)[0], { key: 'vline.ragnar.goal.loot', building: 'longhouse', n: 10 })
  assert.deepEqual(villagerLines('bjorn', fresh, day)[0], { key: 'vline.bjorn.boss', world: 0 })
  assert.equal(keys('bjorn', ctx({ progress: { bossStars: bosses.map(() => 1) } }))[0], 'vline.bjorn.allBosses')
  assert.deepEqual(villagerLines('ylva', fresh, day)[0], { key: 'vline.ylva.event', event: 'midvinterblot', n: 24 })
  assert.deepEqual(villagerLines('ylva', fresh, new Date(2026, 4, 20, 12))[0], { key: 'vline.ylva.next', event: 'midsommar', n: 12 })
  assert.deepEqual(villagerLines('sigrid', ctx({ progress: { bossStars: [1] } }), day)[0], { key: 'vline.sigrid.hero', world: 0 })
  const done = ctx({
    stats: { lootTaken: 5000, dailyWins: 40, kegsBlown: 99 },
    progress: { stars: allWon(3), bossStars: bosses.map(() => 3), heroCrowns: levels.map((_, i) => i) }, runes: 150,
  })
  assert.equal(keys('ragnar', done)[0], 'vline.ragnar.done')
  // every line any villager can say has a text in both languages
  for (const c of [fresh, done, ctx({ stats: { lootTaken: 290 } }), ctx({ progress: { stars: won(sv) } })]) {
    for (const v of VILLAGERS) for (const l of villagerLines(v.key, c, day)) assert.ok(EN[l.key] && SV[l.key], l.key)
  }
  for (const kind of ['loot', 'stars', 'runes', 'ships', 'bosses', 'heroWorlds', 'daily', 'kegs', 'gold', 'world', 'boss', 'heroWorld']) {
    assert.ok(EN[`vline.ragnar.goal.${kind}`] && SV[`vline.ragnar.goal.${kind}`], kind)
  }
})

test('the feast: a building at its top level or the whole village finished', () => {
  const a = villageOf(ctx({ stats: { lootTaken: 900 } }))
  const b = villageOf(ctx({ stats: { lootTaken: 1000 } }))
  assert.ok(feastStarts(a, b), 'the longhouse reaches level 3')
  assert.ok(!feastStarts(villageOf(ctx({ stats: { lootTaken: 40 } })), villageOf(ctx({ stats: { lootTaken: 60 } }))), 'level 1 is no feast')
  assert.ok(!feastStarts(b, b))
  assert.equal(parseFeast(JSON.stringify({ seen: {}, feast: '2026-12-14' })), '2026-12-14')
  assert.equal(parseFeast(JSON.stringify({ seen: {} })), null, 'a 0.8 save has no feast')
  assert.equal(parseFeast('{bad'), null)
  assert.equal(parseFeast(JSON.stringify({ feast: 'soon' })), null)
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
  assert.deepEqual(all.progress!({ stats: { ...emptyStats(), lootTaken: 300 }, progress: emptyProgress(), modes: emptyModes() }), [2, 30], '0.9: Dvärgporten makes 30 levels')
})

test('the seasons follow the calendar, and each has its look in the village', () => {
  const at = (m: number, d: number) => seasonOf(new Date(2026, m - 1, d, 12))
  assert.equal(at(12, 1), 'jul')
  assert.equal(at(12, 14), 'jul')
  assert.equal(at(1, 6), 'jul', 'until Twelfth Night')
  assert.equal(at(1, 7), 'winter')
  assert.equal(at(2, 28), 'winter')
  assert.equal(at(3, 1), 'spring')
  assert.equal(at(5, 31), 'spring')
  assert.equal(at(6, 1), 'summer')
  assert.equal(at(8, 31), 'summer')
  assert.equal(at(9, 1), 'autumn')
  assert.equal(at(11, 30), 'autumn')
  const art = MANIFEST.village
  for (const [season, look] of Object.entries(SEASON_LOOK)) {
    assert.ok(SV[`village.season.${season}`] && EN[`village.season.${season}`], season)
    for (const x of look.extras) assert.ok(art?.extras?.[x], `${season}: ${x} is rendered`)
    if (look.ground) assert.ok(art?.grounds?.[look.ground], `${season}: the ${look.ground} ground is rendered`)
  }
})
