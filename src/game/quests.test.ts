// 0.7 phase 5: the daily quests and Skattkistan.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  questsFor, questStep, recordQuestWin, startDay, todaysQuests, emptyQuests, parseQuests, chestItems, runesToChest,
  CHEST_POOL, RUNES_PER_CHEST, type QuestWin, type QuestProgress, type Quest,
} from './quests.ts'
import { COSMETICS, grant, owns } from './cosmetics.ts'
import { RELICS } from './relics.ts'
import { ACHIEVEMENTS, emptyMeta, emptyStats } from './achievements.ts'
import { emptyProgress } from './progress.ts'
import { emptyModes, mechanicsForTier, type Tier } from './modes.ts'

const win = (o: Partial<QuestWin> = {}): QuestWin =>
  ({ mode: 'campaign', stars: 2, loot: 12, usedUndo: false, usedHint: false, waits: 1, gold: 0, mechanics: [], ...o })
const days = Array.from({ length: 40 }, (_, i) => `2026-12-${String(1 + (i % 28)).padStart(2, '0')}`).map((d, i) => (i < 28 ? d : `2027-01-${String(i - 27).padStart(2, '0')}`))

test('the same day and tier give the same three different quests; other days give others', () => {
  const a = questsFor('2026-12-05', 2), b = questsFor('2026-12-05', 2)
  assert.deepEqual(a, b)
  assert.equal(a.length, 3)
  assert.equal(new Set(a.map(q => q.kind)).size, 3, 'three different kinds')
  const all = new Set(days.map(d => JSON.stringify(questsFor(d, 2))))
  assert.ok(all.size > 20, 'they change from day to day')
})

test('quests only use what the tier knows', () => {
  for (const d of days) {
    for (const tier of [0, 1, 3, 4, 5] as Tier[]) {
      for (const q of questsFor(d, tier)) {
        if (tier === 0) assert.ok(q.kind !== 'mechanic' && q.kind !== 'gold', `${d} tier 0: ${q.kind}`)
        if (tier < 4) assert.notEqual(q.kind, 'gold')
        if (q.mechanic) assert.ok(mechanicsForTier(tier).includes(q.mechanic), `${d}: ${q.mechanic} at tier ${tier}`)
        assert.ok(q.n >= 1)
      }
    }
  }
  const kinds = new Set(days.flatMap(d => questsFor(d, 5).map(q => q.kind)))
  for (const k of ['wins', 'perfect', 'noWait', 'loot', 'daily', 'clean', 'endless', 'mechanic', 'gold']) assert.ok(kinds.has(k as Quest['kind']), k)
})

test('every kind counts the right part of a win', () => {
  const q = (kind: Quest['kind'], extra: Partial<Quest> = {}): Quest => ({ kind, n: 3, ...extra })
  assert.equal(questStep(q('wins'), win()), 1)
  assert.equal(questStep(q('perfect'), win()), 0); assert.equal(questStep(q('perfect'), win({ stars: 3 })), 1)
  assert.equal(questStep(q('noWait'), win()), 0); assert.equal(questStep(q('noWait'), win({ waits: 0 })), 1)
  assert.equal(questStep(q('loot'), win({ loot: 14 })), 14)
  assert.equal(questStep(q('daily'), win()), 0); assert.equal(questStep(q('daily'), win({ mode: 'daily' })), 1)
  assert.equal(questStep(q('clean'), win()), 1); assert.equal(questStep(q('clean'), win({ usedHint: true })), 0)
  assert.equal(questStep(q('endless'), win({ mode: 'endless' })), 1); assert.equal(questStep(q('endless'), win()), 0)
  assert.equal(questStep(q('mechanic', { mechanic: 'ice' }), win({ mechanics: ['key', 'ice'] })), 1)
  assert.equal(questStep(q('mechanic', { mechanic: 'ice' }), win({ mechanics: ['key'] })), 0)
  assert.equal(questStep(q('gold'), win({ gold: 2 })), 2)
})

/** A win that moves every quest of the day (the k-th win of the day plays daily, endless, campaign in turn). */
const finishAll = (qs: Quest[], k = 0): QuestWin => win({
  stars: 3, waits: 0, loot: 99, mode: (['daily', 'endless', 'campaign'] as const)[k % 3],
  gold: 9, mechanics: qs.flatMap(q => (q.mechanic ? [q.mechanic] : [])),
})

test('a finished quest gives one rune, once; a new day starts fresh but keeps the runes', () => {
  const day = '2026-12-05'
  let qp = startDay(emptyQuests(), day, 1)
  const qs = todaysQuests(qp)
  let runes = 0
  for (let k = 0; k < 9; k++) {
    const r = recordQuestWin(qp, day, 1, finishAll(qs, k))
    runes += r.finished.length
    qp = r.qp
  }
  assert.ok(qp.done.every(Boolean), 'enough wins finish every quest')
  assert.equal(qp.runes, 3, 'three quests, three runes – however many raids are won')
  assert.equal(runes, 3)
  const next = recordQuestWin(qp, '2026-12-06', 1, win())
  assert.equal(next.qp.day, '2026-12-06')
  assert.equal(next.qp.runes, 3 + next.finished.length)
  assert.ok(next.qp.counts.every(c => c <= 1), 'counts start over')
  // The tier of a day stays, even if the player reaches a new tier during it.
  const kept = startDay(startDay(emptyQuests(), day, 1), day, 3)
  assert.equal(kept.tier, 1)
})

test('counts stop at the goal, and a quest needs all of it', () => {
  const day = days.find(d => questsFor(d, 1).some(q => q.kind === 'loot'))!
  const i = questsFor(day, 1).findIndex(q => q.kind === 'loot')
  const n = questsFor(day, 1)[i].n
  let { qp } = recordQuestWin(emptyQuests(), day, 1, win({ loot: n - 1 }))
  assert.equal(qp.counts[i], n - 1); assert.equal(qp.done[i], false)
  qp = recordQuestWin(qp, day, 1, win({ loot: 50 })).qp
  assert.equal(qp.counts[i], n); assert.equal(qp.done[i], true)
})

test('Skattkistan opens on every tenth rune and gives the pool in order, then is empty', () => {
  const qp: QuestProgress = { ...emptyQuests(), runes: 9 }
  const day = '2026-12-05'
  let r = { qp, finished: [] as number[], chests: 0 }, chests = 0
  for (let k = 0; k < 9; k++) { r = recordQuestWin(r.qp, day, 0, finishAll(questsFor(day, 0), k)); chests += r.chests }
  assert.equal(r.qp.runes, 12)
  assert.equal(chests, 1, 'one chest when the runes pass ten')
  assert.equal(r.qp.opened, 1)
  assert.deepEqual(chestItems(0, 1), [CHEST_POOL[0]])
  assert.equal(runesToChest(r.qp), 2)
  assert.equal(CHEST_POOL.length, 8)
  assert.deepEqual(chestItems(7, 9), [CHEST_POOL[7]], 'past the end the chest is empty')
  assert.deepEqual(chestItems(9, 10), [])
  // The items exist, come from the chest and are given once.
  for (const id of CHEST_POOL) {
    const x = COSMETICS.find(c => c.id === id) ?? RELICS.find(c => c.id === id)
    assert.ok(x && x.source.kind === 'chest', id)
  }
  let meta = emptyMeta()
  meta = grant(meta, chestItems(0, 2)); meta = grant(meta, chestItems(0, 2))
  assert.deepEqual(meta.owned, CHEST_POOL.slice(0, 2))
  assert.ok(owns(CHEST_POOL[0], { unlocked: {}, owned: meta.owned, bossStars: [] }))
  assert.equal(RUNES_PER_CHEST, 10)
})

test('full days in a row: the streak grows on following days and starts over after a gap', () => {
  let qp = emptyQuests()
  const play = (day: string) => { for (let k = 0; k < 9; k++) qp = recordQuestWin(qp, day, 1, finishAll(questsFor(day, 1), k)).qp }
  play('2026-12-05'); play('2026-12-06'); play('2026-12-07')
  assert.deepEqual(qp.full, { last: '2026-12-07', streak: 3, best: 3 })
  play('2026-12-09')
  assert.deepEqual(qp.full, { last: '2026-12-09', streak: 1, best: 3 })
})

test('saved quests are read back safely', () => {
  assert.deepEqual(parseQuests(null), emptyQuests())
  assert.deepEqual(parseQuests('not json'), emptyQuests())
  const q = parseQuests(JSON.stringify({ day: '2026-12-05', tier: 3, counts: [1, -2, 'x'], done: [true, 'yes'], runes: 23, opened: 9, full: { last: 'bad', streak: 4, best: 2 } }))
  assert.equal(q.day, '2026-12-05'); assert.equal(q.tier, 3)
  assert.deepEqual(q.counts, [1, 0, 0]); assert.deepEqual(q.done, [true, false, false])
  assert.equal(q.runes, 23)
  assert.equal(q.opened, 2, 'never more chests than the runes allow')
  assert.deepEqual(q.full, { last: null, streak: 4, best: 4 })
  const round = { ...emptyQuests(), day: '2026-12-01', tier: 2 as Tier, runes: 7 }
  assert.deepEqual(parseQuests(JSON.stringify(round)), round)
})

test('achievements: Runristare, Hundra runor and Kistan öppnad', () => {
  const c = (quests: Partial<QuestProgress>) => ({ stats: emptyStats(), progress: emptyProgress(), modes: emptyModes(), quests: { ...emptyQuests(), ...quests } })
  const earned = (x: ReturnType<typeof c>) => ACHIEVEMENTS.filter(a => a.done(x)).map(a => a.id)
  assert.deepEqual(earned(c({})), [])
  assert.ok(earned(c({ full: { last: null, streak: 2, best: 7 } })).includes('runristare'))
  assert.ok(!earned(c({ full: { last: null, streak: 6, best: 6 } })).includes('runristare'))
  assert.ok(earned(c({ runes: 100, opened: 10 })).includes('runes-100'))
  assert.ok(earned(c({ runes: 10, opened: 1 })).includes('chest-1'))
  // Old contexts without quests still work.
  assert.ok(!ACHIEVEMENTS.find(a => a.id === 'chest-1')!.done({ stats: emptyStats(), progress: emptyProgress(), modes: emptyModes() }))
})
