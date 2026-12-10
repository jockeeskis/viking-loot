// 0.8 phase 5: Hjältemod – the rules, the crowns, the hero sails and the hero quest.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { levels, worlds, startGame } from './levels.ts'
import { solve } from './solver.ts'
import { heroRule, heroLevel, heroOpen, anyHeroOpen, worldCrowns, heroWorldDone, recordCrown, HERO_KEEPS_THREE, HERO_EXTRA_WAIT, HERO_SLOTS } from './hero.ts'
import { emptyProgress, parseProgress, starsFor } from './progress.ts'
import { COSMETICS, owns, allOwned, type OwnCtx } from './cosmetics.ts'
import { ACHIEVEMENTS, emptyStats, newlyEarned, emptyMeta } from './achievements.ts'
import { emptyModes } from './modes.ts'
import { questsFor, questStep, parseQuests, startDay, emptyQuests, type QuestWin } from './quests.ts'

const withSlots = (i: number, slots: number) => {
  const l = levels[i]
  return { ...l, ships: l.ships ? [{ ...l.ships[0], slots }, ...l.ships.slice(1)] : [{ slots }] }
}

test('every hero level can be won within its hero limit, and the limit is the fewest waits possible', () => {
  for (let i = 0; i < levels.length; i++) {
    const r = solve(startGame(heroLevel(i)))
    assert.ok(r.winnable, `hero level ${i + 1} is winnable`)
    assert.equal(r.minWaits, heroRule(i).waits, `hero level ${i + 1}: the limit is reachable and not looser than needed`)
  }
})

test('two seats wherever the solver allows it; three only where two cannot win at all', () => {
  for (let i = 0; i < levels.length; i++) {
    const two = solve(startGame(withSlots(i, HERO_SLOTS)))
    if (HERO_KEEPS_THREE.includes(i)) {
      assert.equal(two.winnable, false, `level ${i + 1} keeps three seats only because two cannot win`)
      assert.equal(heroRule(i).slots, 3)
      assert.equal(heroRule(i).waits, levels[i].par, 'and then par without help')
    } else {
      assert.equal(heroRule(i).slots, HERO_SLOTS, `level ${i + 1} has two seats`)
      const extra = two.minWaits! > levels[i].par
      assert.equal(HERO_EXTRA_WAIT.includes(i), extra, `level ${i + 1}: one extra wait only when two seats need it`)
    }
  }
  assert.ok(HERO_KEEPS_THREE.length < levels.length / 4, 'most levels have two seats')
})

test('a hero level is the level with fewer seats; colour ships stay, and 3★ means the crown', () => {
  const coloured = levels.findIndex(l => (l.ships?.length ?? 0) > 1 && !HERO_KEEPS_THREE.includes(levels.indexOf(l)))
  const h = heroLevel(coloured)
  assert.equal(h.ships![0].slots, 2)
  assert.deepEqual(h.ships!.slice(1), levels[coloured].ships!.slice(1))
  assert.equal(h.loot, levels[coloured].loot)
  assert.equal(levels[coloured].ships![0].slots ?? 3, 3, 'the campaign level itself is unchanged')
  assert.equal(starsFor(heroRule(4).waits, heroLevel(4).par), 3)
  assert.equal(starsFor(heroRule(4).waits + 1, heroLevel(4).par), 2, 'one wait too many is no crown')
})

test('Hjältemod opens per world with its boss', () => {
  const p = { ...emptyProgress(), bossStars: [0, 2] }
  assert.equal(heroOpen(p, 0), false)
  assert.equal(heroOpen(p, 1), true)
  assert.equal(anyHeroOpen(p), true)
  assert.equal(anyHeroOpen(emptyProgress()), false)
})

test('crowns are kept once each, sorted, and old saves start with none', () => {
  let p = recordCrown(emptyProgress(), 5)
  p = recordCrown(recordCrown(p, 2), 5)
  assert.deepEqual(p.heroCrowns, [2, 5])
  assert.deepEqual(parseProgress(JSON.stringify({ unlocked: 3, stars: [3, 3, 3] }), null).heroCrowns, [])
  assert.deepEqual(parseProgress(JSON.stringify({ unlocked: 3, stars: [3], heroCrowns: [7, 'x', -1, 2.5, 7, 3] }), null).heroCrowns, [3, 7])
  assert.deepEqual(worldCrowns([0, 1, 12, 13], 0), [2, 12])
  assert.deepEqual(worldCrowns([], 6), [0, 12])
})

test('all crowns of a world give its hero sail', () => {
  const sails = COSMETICS.filter(c => c.source.kind === 'hero')
  assert.equal(sails.length, worlds.length, 'one hero sail per world')
  const kusten = Array.from({ length: 12 }, (_, i) => i)
  const ctx = (heroCrowns: number[]): OwnCtx => ({ unlocked: {}, owned: [], bossStars: [], heroCrowns })
  assert.equal(heroWorldDone(kusten, 0), true)
  assert.equal(heroWorldDone(kusten.slice(1), 0), false)
  assert.ok(owns('sail-hjalte-0', ctx(kusten)))
  assert.ok(!owns('sail-hjalte-0', ctx(kusten.slice(1))))
  assert.ok(!owns('sail-hjalte-1', ctx(kusten)))
  assert.ok(!allOwned({ unlocked: {}, owned: [], bossStars: [] }).includes('sail-hjalte-0'), 'contexts without crowns own none')
})

test('the hero achievements', () => {
  const ctx = (heroCrowns: number[]) => ({ stats: emptyStats(), progress: { ...emptyProgress(), heroCrowns }, modes: emptyModes() })
  assert.ok(!newlyEarned(emptyMeta(), ctx([])).includes('hero-1'))
  assert.ok(newlyEarned(emptyMeta(), ctx([3])).includes('hero-1'))
  assert.ok(!newlyEarned(emptyMeta(), ctx([3])).includes('hero-all'))
  assert.ok(newlyEarned(emptyMeta(), ctx(levels.map((_, i) => i))).includes('hero-all'))
  assert.deepEqual(ACHIEVEMENTS.find(a => a.id === 'hero-all')!.progress!(ctx([1, 2])), [2, levels.length])
})

test('the hero quest: only with Hjältemod open, and only a crowned hero win counts', () => {
  const days = Array.from({ length: 60 }, (_, i) => `2027-0${1 + Math.floor(i / 28)}-${String(1 + (i % 28)).padStart(2, '0')}`)
  assert.ok(days.every(d => questsFor(d, 6).every(q => q.kind !== 'hero')))
  assert.ok(days.some(d => questsFor(d, 6, true).some(q => q.kind === 'hero')))
  const w = (o: Partial<QuestWin>): QuestWin => ({ mode: 'hero', stars: 3, loot: 10, usedUndo: false, usedHint: false, waits: 0, gold: 0, mechanics: [], ...o })
  const q = { kind: 'hero' as const, n: 1 }
  assert.equal(questStep(q, w({})), 1)
  assert.equal(questStep(q, w({ stars: 2 })), 0, 'over the limit: no crown')
  assert.equal(questStep(q, w({ mode: 'campaign' })), 0)
  // the day keeps whether Hjältemod was open when it started, and the save remembers it
  const d = startDay(emptyQuests(), '2027-01-02', 6, true)
  assert.equal(d.hero, true)
  assert.equal(startDay(d, '2027-01-02', 6, false).hero, true)
  assert.equal(parseQuests(JSON.stringify(d)).hero, true)
  assert.equal(parseQuests(JSON.stringify({ ...d, hero: undefined })).hero, false)
  assert.equal(parseQuests(JSON.stringify(d)).tier, 6, 'tier 6 (Jotunheim) is kept')
})
