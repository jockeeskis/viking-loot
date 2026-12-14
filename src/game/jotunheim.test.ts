// 0.8 phase 3: Jotunheim's three mechanics – heavy loot, the avalanche and the giant.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  createGame, selectViking, getSelectableVikings, validateLevelGraph, isAvailable,
  type GameState, type LootColor, type LevelLoot, type QueueEntry,
} from './engine.ts'
import { levels, stacks, startGame, optionsOf, GIANT, DRAUG, jarl, WILD } from './levels.ts'
import { bosses } from './bosses.ts'
import { solve, hint } from './solver.ts'
import { blockReason, findsNothing } from './feedback.ts'
import { mechanicsOf, INTROS } from './intros.ts'
import { generate, hashString, type Spec } from './generator.ts'
import { tierFor, mechanicsForTier, withMechanic, dailyLevel, type Tier } from './modes.ts'
import { say, setLang } from './i18n.ts'

const R: LootColor = 'red', B: LootColor = 'blue', Y: LootColor = 'yellow'
const pick = (s: GameState, ...ids: string[]) => ids.reduce(selectViking, s)
const item = (s: GameState, id: string) => s.loot.find(l => l.id === id)!
const types = (s: GameState) => s.events.map(e => e.type)

// --- Nothing old changes ----------------------------------------------------------------

test('regression: levels 1–72, the six bosses (and the old event finales) give the same solver numbers as in 0.7', () => {
  // [winning lines, losing lines, par], computed with the 0.7 engine before Jotunheim was added.
  const v07 = [[1458, 0, 0], [6, 0, 0], [18, 0, 0], [122, 34, 1], [68, 83, 1], [256, 429, 2], [26, 24, 1], [52, 91, 1], [168, 360, 2], [116, 316, 2], [208, 1055, 1], [88, 419, 2], [54, 0, 0], [180, 210, 1], [18, 0, 0], [20, 33, 1], [18, 0, 1], [308, 722, 2], [18, 0, 0], [154, 331, 1], [18, 0, 0], [198, 306, 2], [386, 833, 1], [510, 3852, 0], [18, 0, 0], [74, 76, 2], [18, 0, 0], [42, 70, 2], [18, 0, 1], [276, 280, 2], [54, 0, 0], [4308, 6963, 1], [392, 748, 2], [224, 742, 2], [287, 941, 2], [1296, 9594, 3], [18, 0, 0], [136, 286, 1], [18, 0, 0], [670, 1175, 2], [10, 0, 0], [176, 349, 2], [54, 0, 0], [1484, 2890, 1], [264, 641, 2], [420, 1892, 2], [238, 1414, 1], [1786, 11332, 1], [18, 0, 0], [544, 895, 1], [18, 0, 1], [272, 759, 2], [98, 0, 1], [6956, 11169, 2], [908, 3383, 0], [4738, 16973, 2], [224, 1098, 2], [2850, 20740, 0], [1208, 8696, 1], [11182, 96708, 2], [18, 0, 0], [476, 962, 2], [18, 0, 1], [252, 687, 2], [390, 0, 0], [2686, 9700, 1], [810, 3416, 2], [2332, 9338, 2], [524, 2728, 2], [3774, 22291, 1], [1846, 14290, 3], [2042, 33765, 2], [124, 331, 1], [32, 130, 2], [78, 466, 5], [468, 2419, 1], [2764, 18598, 1], [9760, 48231, 1], [216, 974, 2], [300, 929, 2], [1060, 3027, 1], [9168, 30150, 2]]
  const all = [...levels.slice(0, 72), ...bosses.filter(b => b.world < 6).map(b => b.level)]  // the event finales (the last four numbers) became bosses in 0.9
  assert.equal(all.length, v07.length - 4)
  all.forEach((l, i) => {
    const r = solve(startGame(l))
    assert.deepEqual([r.winningLines, r.losingLines, r.minWaits], v07[i], l.name)
  })
})

test('regression: Dagens räd for tiers 0–5 is the same level as in 0.7', () => {
  const v07 = [3271468323, 683510847, 2251962099, 2706425262, 1655983473, 1492545320]
  v07.forEach((h, tier) => {
    const l = dailyLevel('2026-12-07', tier as Tier)
    assert.equal(hashString(JSON.stringify([l.queue, l.loot, l.ships, l.raven, l.par])), h, `tier ${tier}`)
  })
})

// --- Heavy loot -------------------------------------------------------------------------

test('heavy loot fills both carry slots: a fresh viking takes it and sails home', () => {
  const s = selectViking(createGame([{ id: 'h', color: R, heavy: true }, { id: 'r', color: R }], [R, R]), 'v1')
  assert.ok(item(s, 'h').collected)
  assert.ok(!item(s, 'r').collected, 'no room left for the second red')
  assert.ok(types(s).includes('return'))
  assert.equal(s.waiting.length, 0)
})

test('a viking that has already taken something cannot lift heavy loot – it waits for a fresh one', () => {
  // The plain red comes first in the level, so the viking takes it and has only one slot left.
  const s0 = createGame([{ id: 'r', color: R }, { id: 'h', color: R, heavy: true }, { id: 'y', color: Y }], [R, R, Y])
  const s1 = selectViking(s0, 'v1')
  assert.ok(item(s1, 'r').collected && !item(s1, 'h').collected)
  assert.deepEqual(s1.waiting.map(w => [w.id, w.collectedCount]), [['v1', 1]])
  const s2 = selectViking(s1, 'v2') // a fresh red takes the heavy one; v1 still waits for something light
  assert.ok(item(s2, 'h').collected)
  assert.ok(s2.waiting.some(w => w.id === 'v1'))
  // Blocking puts the heavy one first: then the fresh viking takes it and the light one stays.
  const t = selectViking(createGame([{ id: 'h', color: R, heavy: true }, { id: 'r', color: R }], [R, R]), 'v1')
  assert.ok(item(t, 'h').collected && !item(t, 'r').collected)
})

test('a jarl takes heavy loot and one more; Ylva takes its colour; a seated viking with two free slots takes it later', () => {
  const j = selectViking(createGame([{ id: 'h', color: B, heavy: true }, { id: 'b', color: B }, { id: 'y', color: Y }], [jarl(B), Y]), 'v1')
  assert.ok(item(j, 'h').collected && item(j, 'b').collected)
  const w = selectViking(createGame([{ id: 'h', color: Y, heavy: true }, { id: 'r', color: R }], [WILD, R]), 'v1')
  assert.ok(w.events.some(e => e.type === 'color' && e.color === 'yellow') && item(w, 'h').collected)
  // The heavy item stands behind a red; the blue waits empty-handed and takes it as soon as it is free.
  const s0 = createGame([{ id: 'h', color: B, heavy: true, blockedBy: ['r'] }, { id: 'r', color: R }, { id: 'y', color: Y }], [B, R, Y])
  const s1 = pick(s0, 'v1', 'v2')
  assert.ok(item(s1, 'h').collected)
  assert.ok(s1.events.some(e => e.type === 'collect' && e.lootId === 'h' && e.fromWaiting))
})

test('stacks: +r is heavy loot; validation keeps heavy loot plain and out of chains', () => {
  const loot = stacks(['r+b', 'y'])
  assert.equal(loot.find(l => l.id === 'c1-2')?.heavy, true)
  assert.equal(loot.find(l => l.id === 'c1-1')?.heavy, undefined)
  validateLevelGraph(loot)
  assert.throws(() => stacks(['+R']), /Heavy/)
  assert.throws(() => stacks(['+-r', '-r']), /Heavy/)
  assert.throws(() => stacks(['+$']), /Heavy/)
  assert.throws(() => validateLevelGraph([{ id: 'a', color: R, heavy: true, chain: 'b' }, { id: 'b', color: R }]), /chained/)
  assert.throws(() => validateLevelGraph([{ id: 'a', gold: true, heavy: true }]), /colour/)
  assert.throws(() => validateLevelGraph([{ id: 'a', color: R, heavy: true, hits: 2 }]), /plain/)
})

// --- The avalanche ----------------------------------------------------------------------

test('the avalanche: at the end of every N-th move snow covers the front of every pile for the next move', () => {
  // Two piles: r behind b, and y alone. Snow every 2nd move.
  const loot: LevelLoot[] = [{ id: 'r', color: R, blockedBy: ['b'] }, { id: 'b', color: B }, { id: 'y', color: Y }, { id: 'y2', color: Y }]
  const s0 = createGame(loot, [R, Y, B, Y, R], undefined, { avalanche: 2 })
  const s1 = selectViking(s0, 'v1') // red finds nothing (r is behind b) and waits
  assert.ok(!types(s1).includes('avalanche'))
  const s2 = selectViking(s1, 'v2') // yellow takes y and y2; then the snow falls on b (the only front left)
  assert.deepEqual(s2.events.filter(e => e.type === 'avalanche'), [{ type: 'avalanche', lootIds: ['b'] }])
  assert.equal(types(s2).at(-1), 'avalanche', 'the snow falls at the end of the move')
  assert.equal(item(s2, 'b').frozenLeft, 2)
  assert.equal(item(s2, 'b').snow, true)
  assert.equal(item(s2, 'r').frozenLeft, 0, 'only the front item is covered')
  // Move 3: blue cannot reach b under the snow and waits.
  const s3 = selectViking(s2, 'v3')
  assert.ok(!item(s3, 'b').collected)
  assert.ok(!isAvailable(s3, item(s3, 'b')))
  assert.deepEqual(s3.waiting.map(w => w.id), ['v1', 'v3'])
  // Move 4: the snow melts as it starts; the seated blue takes b, and then the seated red takes r.
  const s4 = selectViking(s3, 'v4')
  assert.ok(types(s4).includes('thaw'))
  assert.ok(item(s4, 'b').collected && item(s4, 'r').collected)
  assert.equal(s4.status, 'won')
})

test('the snow melts as the move after next starts, and a waiting viking takes what was under it', () => {
  const loot: LevelLoot[] = [{ id: 'b', color: B }, { id: 'y', color: Y }, { id: 'r1', color: R }, { id: 'r2', color: R }, { id: 'r3', color: R }, { id: 'r4', color: R }]
  const s0 = createGame(loot, [R, R, B, Y], undefined, { avalanche: 2 })
  const s2 = pick(s0, 'v1', 'v2') // the reds take r1–r4; at the end of move 2 snow covers b and y
  assert.deepEqual(s2.events.find(e => e.type === 'avalanche'), { type: 'avalanche', lootIds: ['b', 'y'] })
  const s3 = selectViking(s2, 'v3') // the snow is still there: blue finds nothing and waits
  assert.deepEqual(s3.waiting.map(w => w.id), ['v3'])
  assert.ok(!types(s3).includes('avalanche') && !types(s3).includes('thaw'))
  const s4 = selectViking(s3, 'v4') // it melts: yellow takes y, the seated blue takes b
  assert.ok(types(s4).includes('thaw'))
  assert.equal(s4.status, 'won')
  assert.equal(item(s4, 'b').snow, false)
})

test('the last viking uncovering something for a waiter on its second try does not stall the raid', () => {
  // Found by the generator: sending the front viking every time, the last red waits behind a blue, the
  // seated blue takes it, the red then takes the red behind and sits – and a blue is free for the waiter.
  let s = startGame({ loot: stacks(['yrr', 'yrr', 'rbrb']), queue: [Y, R, R, B, R], avalanche: 3 })
  while (s.status === 'playing' && getSelectableVikings(s).length) s = selectViking(s, getSelectableVikings(s)[0].id)
  assert.notEqual(s.status, 'playing', 'with an empty queue the raid is decided')
  assert.ok(s.events.some(e => e.type === 'collect' && e.fromWaiting && e.lootId === 'c3-2'))
})

test('the avalanche leaves stones alone, needs a whole number ≥ 2 in levels and is part of the level options', () => {
  const loot = stacks(['rs', 'by'])
  const s = selectViking(createGame(loot, [Y, B, R], undefined, { avalanche: 1 }), 'v1')
  const covered = s.events.find(e => e.type === 'avalanche')
  assert.ok(covered && covered.type === 'avalanche' && covered.lootIds.every(id => item(s, id).kind === 'loot'))
  assert.throws(() => validateLevelGraph([{ id: 'a', color: R }], undefined, undefined, { avalanche: 1 }), /avalanche/)
  validateLevelGraph([{ id: 'a', color: R }], undefined, undefined, { avalanche: 3 })
  assert.deepEqual(optionsOf({ avalanche: 4 }), { raven: undefined, avalanche: 4 })
  assert.equal(startGame({ loot: [{ id: 'a', color: R, at: [0, 0] }], queue: [R], avalanche: 3 }).avalanche, 3)
})

// --- The giant --------------------------------------------------------------------------

test('the giant moves the front item of the tallest pile in front of the shortest one', () => {
  // Pile 1: r1 r2 b (back→front), pile 2: y alone.
  const loot = stacks(['rrb', 'y'])
  const s0 = createGame(loot, [GIANT, R, B, Y])
  const s1 = selectViking(s0, 'v1')
  assert.deepEqual(s1.events.find(e => e.type === 'giant'), { type: 'giant', vikingId: 'v1', lootId: 'c1-3', onto: 'c2-1' })
  assert.equal(item(s1, 'c1-3').onto, 'c2-1')
  assert.ok(isAvailable(s1, item(s1, 'c1-2')), 'the red behind the blue is free now')
  assert.ok(isAvailable(s1, item(s1, 'c1-3')), 'the blue stands in front of the yellow')
  assert.ok(!isAvailable(s1, item(s1, 'c2-1')), 'the yellow is behind the blue now')
  assert.equal(s1.waiting.length, 0, 'the giant takes no seat')
  assert.ok(types(s1).includes('return'))
  assert.equal(s1.moves, 1)
  const won = pick(s1, 'v2', 'v3', 'v4')
  assert.equal(won.status, 'won')
})

test('the giant: ties go to the pile first in the level; with fewer than two piles he does nothing', () => {
  // Three piles of two: the first is the tallest (tie), the shortest other one is the second (tie).
  const s = selectViking(createGame(stacks(['ry', 'by', 'yb']), [GIANT, R]), 'v1')
  assert.deepEqual(s.events.find(e => e.type === 'giant'), { type: 'giant', vikingId: 'v1', lootId: 'c1-2', onto: 'c2-2' })
  const one = selectViking(createGame(stacks(['rb']), [GIANT, B, R]), 'v1')
  assert.deepEqual(one.events.find(e => e.type === 'giant'), { type: 'giant', vikingId: 'v1', lootId: null, onto: null })
  assert.ok(!findsNothing(createGame(stacks(['rb']), [GIANT, B, R]), 'v1'), 'the giant carries nothing, so he is never "finding nothing"')
})

test('a waiting viking takes what the giant uncovers; stones stay where they are', () => {
  // Blue waits (b stands behind y). The giant lifts y off the taller pile, and the blue takes b at once.
  const s0 = createGame(stacks(['by', 'r']), [B, GIANT, Y, R])
  const s1 = selectViking(s0, 'v1')
  assert.deepEqual(s1.waiting.map(w => w.id), ['v1'])
  const s2 = selectViking(s1, 'v2')
  assert.ok(item(s2, 'c1-1').collected && s2.events.some(e => e.type === 'collect' && e.lootId === 'c1-1' && e.fromWaiting))
  // A pile with a stone in front is not a pile the giant uses.
  const st = selectViking(createGame(stacks(['ry', 'bs', 'yr']), [GIANT, R]), 'v1')
  const g = st.events.find(e => e.type === 'giant')
  assert.ok(g && g.type === 'giant' && g.lootId !== 'c2-2' && g.onto !== 'c2-2')
})

test('validation keeps the giant away from the tide, chains, swaps and the draug', () => {
  assert.throws(() => validateLevelGraph(stacks(['≈rb', 'y']), undefined, [GIANT, R]), /tide/)
  assert.throws(() => validateLevelGraph(stacks(['-r', '-r']), undefined, [GIANT, R]), /chains/)
  assert.throws(() => validateLevelGraph(stacks(['rb', 'y']), undefined, [GIANT, DRAUG, R]), /draug/)
  validateLevelGraph(stacks(['r+b', 'y']), undefined, [GIANT, R, B, Y], { avalanche: 3 })
})

// --- The solver ---------------------------------------------------------------------------

/** The same numbers as solve(), by plain search without a memo – slow, but it cannot share a wrong key. */
function bruteForce(s: GameState): { wins: number; losses: number; minWaits: number } {
  if (s.status === 'won') return { wins: 1, losses: 0, minWaits: 0 }
  if (s.status === 'lost') return { wins: 0, losses: 1, minWaits: Infinity }
  let wins = 0, losses = 0, minWaits = Infinity
  for (const v of getSelectableVikings(s)) {
    const next = selectViking(s, v.id)
    const r = bruteForce(next)
    wins += r.wins; losses += r.losses
    minWaits = Math.min(minWaits, r.minWaits + (next.waits - s.waits))
  }
  return { wins, losses, minWaits }
}

test('the solver key holds for heavy loot, the avalanche and the giant (memo = search without memo)', () => {
  const cases: { loot: LevelLoot[]; queue: QueueEntry[]; avalanche?: number }[] = [
    { loot: stacks(['r+b', 'yr', 'b+y']), queue: [R, B, Y, B, Y, R, R] },
    { loot: stacks(['rby', 'ybr', 'br']), queue: [R, Y, B, R, B, Y, B, R], avalanche: 3 },
    { loot: stacks(['rrb', 'yb', 'ry']), queue: [GIANT, R, B, Y, R, B, GIANT] },
    { loot: stacks(['r+b', 'byr', 'y']), queue: [B, GIANT, R, Y, B, R, Y], avalanche: 4 },
  ]
  let anyLoss = false, anyWin = false
  for (const c of cases) {
    validateLevelGraph(c.loot, undefined, c.queue, { avalanche: c.avalanche })
    const g = createGame(c.loot, c.queue, undefined, { avalanche: c.avalanche })
    const r = solve(g), b = bruteForce(g)
    assert.deepEqual([r.winningLines, r.losingLines, r.minWaits ?? Infinity], [b.wins, b.losses, b.minWaits], JSON.stringify(c.queue))
    anyLoss ||= r.losingLines > 0; anyWin ||= r.winningLines > 0
    if (r.winnable) assert.ok(hint(g))
  }
  assert.ok(anyLoss && anyWin, 'the cases include both wins and losses')
})

// --- Explanations, intros, modes and the generator ----------------------------------------

test('explanations: heavy loot names who can carry it, snow says when it melts', () => {
  setLang('sv')
  const s0 = createGame([{ id: 'h', color: R, heavy: true }, { id: 'b', color: B }, { id: 'y', color: Y }], [Y, B, R], undefined, { avalanche: 1 })
  const heavy = blockReason(s0, 'h')
  assert.equal(heavy?.key, 'block.heavy')
  assert.ok(say(heavy!).includes('två lediga'))
  const s1 = selectViking(s0, 'v1') // snow covers h and b
  const snow = blockReason(s1, 'h')
  assert.equal(snow?.key, 'block.snow')
  assert.ok(say(snow!).includes('2'))
  setLang('en')
  assert.ok(say(snow!).includes('snow'))
  setLang('sv')
})

test('intros, mechanicsOf and tier 6 know the three new mechanics', () => {
  for (const m of ['heavy', 'avalanche', 'giant'] as const) assert.ok(INTROS[m].title && INTROS[m].text)
  const level = { name: 'x', hint: '', par: 0, loot: stacks(['r+b', 'y']), queue: [GIANT, R, B, Y], avalanche: 3 }
  assert.deepEqual(mechanicsOf(level).slice(-3), ['heavy', 'avalanche', 'giant'])
  assert.equal(tierFor([true, true, true, true, true, true]), 5)
  assert.equal(tierFor([true, true, true, true, true, true, true]), 6)
  assert.deepEqual(mechanicsForTier(6).slice(-3), ['heavy', 'avalanche', 'giant'])
  // The giant never joins the tide, chains or the draug in a generated raid (and the other way round).
  const rand = () => 0.5
  const base: Spec = { heights: [3, 3, 3], min: 0.2, max: 0.5 }
  assert.equal(withMechanic(withMechanic(base, 'tide', rand), 'giant', rand).giants, undefined)
  assert.equal(withMechanic(withMechanic(base, 'giant', rand), 'chain', rand).chains, undefined)
  assert.equal(withMechanic(base, 'avalanche', rand).avalanche, 4)
})

test('the generator makes winnable levels with heavy loot, the avalanche and the giant', () => {
  const spec: Spec = { heights: [3, 3, 3], heavies: 1, avalanche: 3, giants: 1, min: 0.1, max: 0.8 }
  const f = generate(spec, 7, 3000)
  assert.ok(f, 'a level was found')
  const loot = stacks(f!.columns)
  assert.ok(loot.some(l => l.heavy))
  assert.equal(f!.avalanche, 3)
  assert.ok(f!.queue.some(q => typeof q !== 'string' && q.kind === 'giant'))
  validateLevelGraph(loot, f!.ships, f!.queue, optionsOf(f!))
  assert.ok(solve(startGame({ ...f!, loot })).winnable)
})
