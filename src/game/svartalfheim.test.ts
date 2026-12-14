// 0.9 phase 2: Svartalfheim's three mechanics – the dwarf, the mine cart and the cave-in.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  createGame, selectViking, getSelectableVikings, validateLevelGraph, isAvailable, dwarfCanReach, cartLeft,
  type GameState, type LootColor, type LevelLoot, type QueueEntry, type GameOptions,
} from './engine.ts'
import { levels, stacks, startGame, optionsOf, dwarf, GIANT, SCOUT } from './levels.ts'
import { bosses } from './bosses.ts'
import { solve, hint } from './solver.ts'
import { blockReason } from './feedback.ts'
import { mechanicsOf, INTROS } from './intros.ts'
import { generate, hashString, type Spec } from './generator.ts'
import { tierFor, mechanicsForTier, withMechanic, dailyLevel, type Tier } from './modes.ts'
import { describeBoard, describeQueue, describeMove } from './a11y.ts'
import { say, setLang } from './i18n.ts'

const R: LootColor = 'red', B: LootColor = 'blue', Y: LootColor = 'yellow'
const item = (s: GameState, id: string) => s.loot.find(l => l.id === id)!
const types = (s: GameState) => s.events.map(e => e.type)

// --- Nothing old changes ----------------------------------------------------------------

test('regression: levels 1–84, the seven bosses (and the old event finales) give the same solver numbers as in 0.8', () => {
  // [winning lines, losing lines, par], computed with the 0.8 engine before Svartalfheim was added.
  const v08 = [[1458,0,0],[6,0,0],[18,0,0],[122,34,1],[68,83,1],[256,429,2],[26,24,1],[52,91,1],[168,360,2],[116,316,2],[208,1055,1],[88,419,2],[54,0,0],[180,210,1],[18,0,0],[20,33,1],[18,0,1],[308,722,2],[18,0,0],[154,331,1],[18,0,0],[198,306,2],[386,833,1],[510,3852,0],[18,0,0],[74,76,2],[18,0,0],[42,70,2],[18,0,1],[276,280,2],[54,0,0],[4308,6963,1],[392,748,2],[224,742,2],[287,941,2],[1296,9594,3],[18,0,0],[136,286,1],[18,0,0],[670,1175,2],[10,0,0],[176,349,2],[54,0,0],[1484,2890,1],[264,641,2],[420,1892,2],[238,1414,1],[1786,11332,1],[18,0,0],[544,895,1],[18,0,1],[272,759,2],[98,0,1],[6956,11169,2],[908,3383,0],[4738,16973,2],[224,1098,2],[2850,20740,0],[1208,8696,1],[11182,96708,2],[18,0,0],[476,962,2],[18,0,1],[252,687,2],[390,0,0],[2686,9700,1],[810,3416,2],[2332,9338,2],[524,2728,2],[3774,22291,1],[1846,14290,3],[2042,33765,2],[18,0,0],[1434,2940,2],[54,0,1],[292,954,2],[54,0,1],[494,902,2],[150,564,2],[112,561,2],[674,3682,1],[562,3704,1],[1488,10011,5],[1782,18220,2],[124,331,1],[32,130,2],[78,466,5],[468,2419,1],[2764,18598,1],[9760,48231,1],[3660,30923,3],[216,974,2],[300,929,2],[1060,3027,1],[9168,30150,2]]
  const all = [...levels.slice(0, 84), ...bosses.filter(b => b.world < 7).map(b => b.level)]  // the event finales (the last four numbers) became bosses in 0.9
  assert.equal(all.length, v08.length - 4)
  all.forEach((l, i) => {
    const r = solve(startGame(l))
    assert.deepEqual([r.winningLines, r.losingLines, r.minWaits], v08[i], l.name)
  })
})

test('regression: Dagens räd for tiers 0–6 is the same level as in 0.8', () => {
  const v08 = [120875863,747658259,2893051408,216902770,3729438607,1399085737,1873560406]
  v08.forEach((h, tier) => {
    const l = dailyLevel('2026-12-14', tier as Tier)
    assert.equal(hashString(JSON.stringify([l.queue, l.loot, l.ships, l.raven, l.avalanche, l.par])), h, `tier ${tier}`)
  })
})

// --- The dwarf ------------------------------------------------------------------------------

test('the dwarf takes the back item of a pile, in his colour – an ordinary viking cannot reach it', () => {
  // 'rb': the red item stands at the back, the blue one in front of it.
  const loot = stacks(['rb', 'y'])
  const s0 = createGame(loot, [dwarf(R), R, B, Y])
  assert.ok(!isAvailable(s0, item(s0, 'c1-1')), 'the red one is behind the blue one')
  assert.ok(dwarfCanReach(s0, item(s0, 'c1-1')))
  const s1 = selectViking(s0, 'v1')
  assert.ok(item(s1, 'c1-1').collected, 'the dwarf dug out the red one from below')
  assert.ok(!item(s1, 'c1-2').collected)
  assert.deepEqual(s1.waiting.map(w => [w.id, w.kind, w.collectedCount]), [['v1', 'dwarf', 1]])
  // An ordinary red viking would have found nothing.
  const plain = selectViking(createGame(loot, [R, dwarf(R), B, Y]), 'v1')
  assert.ok(!plain.events.some(e => e.type === 'collect'))
})

test('a lone item is both front and back; the dwarf keeps digging after each item he takes', () => {
  const s = selectViking(createGame(stacks(['rr', 'b']), [dwarf(R), B]), 'v1')
  assert.ok(item(s, 'c1-1').collected && item(s, 'c1-2').collected, 'back first, then the one left')
  assert.ok(types(s).includes('return'))
})

test('a waiting dwarf takes the next back item as soon as it shows', () => {
  // 'ry': red at the back, yellow in front. The yellow dwarf finds nothing (red is at the back) and sits down;
  // the red dwarf takes the red back item, and the yellow one is the back of the pile now.
  const s0 = createGame(stacks(['ry', 'bb']), [dwarf(Y), dwarf(R), B])
  const s1 = selectViking(s0, 'v1')
  assert.deepEqual(s1.waiting.map(w => w.id), ['v1'])
  const s2 = selectViking(s1, 'v2')
  assert.ok(item(s2, 'c1-1').collected && item(s2, 'c1-2').collected)
  assert.ok(s2.events.some(e => e.type === 'collect' && e.vikingId === 'v1' && e.fromWaiting && e.lootId === 'c1-2'))
})

test('the dwarf leaves hidden, frozen, locked, tide and chained items alone; stones stop him', () => {
  const reach = (loot: LevelLoot[], id: string) => { const s = createGame(loot, [dwarf(R), R, R, R]); return dwarfCanReach(s, item(s, id)) }
  assert.ok(!reach(stacks(['?rb', 'y']), 'c1-1'), 'hidden: he cannot see its colour')
  assert.ok(!reach(stacks(['~3rb', 'y']), 'c1-1'), 'frozen')
  assert.ok(!reach(stacks(['#rb', '!r']), 'c1-1'), 'locked')
  assert.ok(!reach(stacks(['≈rb', 'y']), 'c1-1'), 'tide')
  assert.ok(!reach(stacks(['-rb', '-r']), 'c1-1'), 'chained')
  assert.ok(reach(stacks(['rsb', 'yy']), 'c1-1'), 'he digs in from below, so a stone in front does not stop him')
  assert.ok(!reach(stacks(['rsb', 'yy']), 'c1-2'), 'a stone is no loot')
  assert.ok(reach(stacks(['+rb', 'y']), 'c1-1'), 'heavy loot is fine (he has two free slots)')
})

// --- The mine cart --------------------------------------------------------------------------

test('the mine cart rolls out at the end of every N-th move and back in after N more; a waiter takes its loot', () => {
  const loot: LevelLoot[] = [{ id: 'c', color: R, cart: true }, { id: 'b1', color: B }, { id: 'b2', color: B }, { id: 'y1', color: Y }, { id: 'y2', color: Y }, { id: 'r', color: R }]
  const opts: GameOptions = { cart: 2 }
  validateLevelGraph(loot, undefined, [B, Y, R, SCOUT], opts)
  const s0 = createGame(loot, [B, Y, SCOUT, R, SCOUT], undefined, opts)
  assert.ok(s0.cartIn && isAvailable(s0, item(s0, 'c')))
  assert.equal(cartLeft(s0), 2)
  const s1 = selectViking(s0, 'v1') // blue
  assert.equal(cartLeft(s1), 1)
  const s2 = selectViking(s1, 'v2') // yellow; the cart rolls out at the end of move 2
  assert.ok(s2.events.some(e => e.type === 'cart' && !e.in))
  assert.ok(!s2.cartIn && !isAvailable(s2, item(s2, 'c')))
  const s3 = selectViking(s2, 'v3') // the scout: nothing changes
  assert.ok(!s3.cartIn)
  const s4 = selectViking(s3, 'v4') // red takes r, sits down, and the cart rolls in at the end of move 4
  assert.ok(s4.events.some(e => e.type === 'wait' && e.vikingId === 'v4'))
  assert.ok(s4.events.some(e => e.type === 'cart' && e.in), 'back in at the end of move 4')
  assert.ok(s4.events.some(e => e.type === 'collect' && e.lootId === 'c' && e.vikingId === 'v4' && e.fromWaiting), 'the waiting red viking takes the cart loot as it rolls in')
  assert.deepEqual(s4.waiting, [], 'full, so it sails home')
  assert.equal(s4.status, 'won')
})

test('stacks: = puts a pile on the cart; validation wants both a period and cart loot, and no stones or giant', () => {
  const loot = stacks(['=rb', 'yy'])
  assert.deepEqual(loot.filter(l => l.cart).map(l => l.id), ['c1-1', 'c1-2'])
  assert.throws(() => stacks(['=rsb', 'y']), /stones/)
  assert.throws(() => validateLevelGraph(loot, undefined, [R, B, Y]), /period/)
  assert.throws(() => validateLevelGraph(stacks(['rb']), undefined, [R, B], { cart: 2 }), /loot in the mine cart/)
  assert.throws(() => validateLevelGraph(loot, undefined, [R, B, Y], { cart: 1 }), /≥ 2/)
  assert.throws(() => validateLevelGraph(loot, undefined, [GIANT, R, B, Y], { cart: 3 }), /giant/)
  validateLevelGraph(loot, undefined, [dwarf(R), B, Y], { cart: 3 })
  assert.equal(optionsOf({ cart: 3 }).cart, 3)
  assert.equal(optionsOf({}).cart, undefined)
})

// --- The cave-in ----------------------------------------------------------------------------

test('a cave-in: taking the marked item covers the fronts of the neighbouring piles for the next move', () => {
  const loot = stacks(['rb', '@y', 'br'])
  assert.deepEqual(loot.find(l => l.id === 'c2-1')!.cavein, ['c1-1', 'c1-2', 'c3-1', 'c3-2'])
  const s0 = createGame(loot, [Y, B, R, B, R])
  const s1 = selectViking(s0, 'v1') // yellow takes the cave-in item
  const ev = s1.events.find(e => e.type === 'cavein')
  assert.deepEqual(ev && ev.type === 'cavein' ? ev.covered : null, ['c1-2', 'c3-2'], 'only the fronts')
  assert.ok(item(s1, 'c1-2').rubble && item(s1, 'c1-2').frozenLeft === 2)
  assert.ok(!item(s1, 'c1-1').rubble, 'what stands behind is not covered')
  const s2 = selectViking(s1, 'v2') // blue: the rubble is still there during this move
  assert.ok(!item(s2, 'c1-2').collected)
  assert.ok(!s2.events.some(e => e.type === 'collect' && e.vikingId === 'v2'))
  const s3 = selectViking(s2, 'v3') // red: the rock is gone as this move starts, and the waiting blue takes its loot
  assert.ok(s3.events.some(e => e.type === 'thaw' && e.lootId === 'c1-2'))
  assert.ok(item(s3, 'c1-2').collected && item(s3, 'c3-2').collected)
  assert.ok(!item(s3, 'c1-2').rubble)
})

test('validation and stacks keep the cave-in to loot that reaches something', () => {
  assert.throws(() => stacks(['@s', 'r']), /stone/)
  assert.throws(() => validateLevelGraph(stacks(['@r']), undefined, [R, R]), /reaches nothing/)
  assert.throws(() => validateLevelGraph([{ id: 'a', color: R, cavein: ['x'] }], undefined, [R]), /unknown/)
  assert.throws(() => validateLevelGraph([{ id: 'a', color: R, cavein: ['a'] }], undefined, [R]), /itself/)
})

// --- The solver -----------------------------------------------------------------------------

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

test('the solver key holds for the dwarf, the cart and the cave-in (memo = search without memo)', () => {
  const cases: { loot: LevelLoot[]; queue: QueueEntry[]; cart?: number }[] = [
    { loot: stacks(['rby', 'ybr', 'br']), queue: [dwarf(R), Y, B, dwarf(B), R, Y, B, R] },
    { loot: stacks(['=rby', 'yb', 'rb']), queue: [R, Y, B, B, R, Y, B, R], cart: 2 },
    { loot: stacks(['rb', '@yr', 'by']), queue: [Y, B, R, B, R, Y, B, Y] },
    { loot: stacks(['=b@r', 'yrb', 'yb']), queue: [B, dwarf(Y), R, B, Y, R, B], cart: 3 },
  ]
  let anyLoss = false, anyWin = false
  for (const c of cases) {
    validateLevelGraph(c.loot, undefined, c.queue, { cart: c.cart })
    const g = createGame(c.loot, c.queue, undefined, { cart: c.cart })
    const r = solve(g), b = bruteForce(g)
    assert.deepEqual([r.winningLines, r.losingLines, r.minWaits ?? Infinity], [b.wins, b.losses, b.minWaits], JSON.stringify(c.queue))
    anyLoss ||= r.losingLines > 0; anyWin ||= r.winningLines > 0
    if (r.winnable) assert.ok(hint(g))
  }
  assert.ok(anyLoss && anyWin, 'the cases include both wins and losses')
})

// --- Explanations, intros, modes, the generator and the screen reader -------------------------

test('explanations: the dwarf, the cart, the rubble and the cave-in', () => {
  setLang('sv')
  const s0 = createGame(stacks(['=r', 'b@y', 'yb']), [dwarf(Y), B, R, Y, B], undefined, { cart: 1 })
  // c3-1 (yellow) stands behind c3-2 – a yellow dwarf is in the queue.
  const dw = blockReason(s0, 'c3-1')
  assert.equal(dw?.key, 'block.dwarf')
  assert.ok(say(dw!).includes('en gul dvärg'))
  const ci = blockReason(s0, 'c2-2')
  assert.equal(ci?.key, 'block.cavein')
  const s1 = selectViking(s0, 'v2') // blue: the cart rolls out at the end of the move
  const cart = blockReason(s1, 'c1-1')
  assert.equal(cart?.key, 'block.cart')
  assert.ok(say(cart!).includes('1 drag'))
  const s2 = selectViking(createGame(stacks(['rb', '@y']), [Y, B, R]), 'v1')
  const rubble = blockReason(s2, 'c1-2')
  assert.equal(rubble?.key, 'block.rubble')
  setLang('en')
  assert.ok(say(rubble!).includes('rubble'))
  setLang('sv')
})

test('intros, mechanicsOf and tier 7 know the three new mechanics', () => {
  for (const m of ['dwarf', 'cart', 'cavein'] as const) assert.ok(INTROS[m].title && INTROS[m].text)
  const level = { name: 'x', hint: '', par: 0, loot: stacks(['=rb', '@yb']), queue: [dwarf(R), B, Y, B], cart: 3 }
  assert.deepEqual(mechanicsOf(level).slice(-3), ['dwarf', 'cart', 'cavein'])
  assert.equal(tierFor([true, true, true, true, true, true, true]), 6)
  assert.equal(tierFor([true, true, true, true, true, true, true, true]), 7)
  assert.deepEqual(mechanicsForTier(7).slice(-3), ['dwarf', 'cart', 'cavein'])
  // The cart never joins the giant in a generated raid (and the other way round).
  const rand = () => 0.5
  const base: Spec = { heights: [3, 3, 3], min: 0.2, max: 0.5 }
  assert.equal(withMechanic(withMechanic(base, 'giant', rand), 'cart', rand).cart, undefined)
  assert.equal(withMechanic(withMechanic(base, 'cart', rand), 'giant', rand).giants, undefined)
  assert.equal(withMechanic(base, 'cart', rand).cart, 3)
})

test('the generator makes winnable levels with dwarves, the mine cart and cave-ins', () => {
  const spec: Spec = { heights: [3, 4, 3], dwarfs: 1, cart: 3, caveins: 1, min: 0.1, max: 0.8 }
  const f = generate(spec, 9, 3000)
  assert.ok(f, 'a level was found')
  const loot = stacks(f!.columns)
  assert.ok(loot.some(l => l.cart) && loot.some(l => l.cavein?.length))
  assert.equal(f!.cart, 3)
  assert.ok(f!.queue.some(q => typeof q !== 'string' && q.kind === 'dwarf'))
  validateLevelGraph(loot, f!.ships, f!.queue, optionsOf(f!))
  assert.ok(solve(startGame({ ...f!, loot })).winnable)
})

test('the screen reader names dwarves and tells where the cart is', () => {
  setLang('sv')
  const s = createGame(stacks(['=rb', 'yy']), [dwarf(R), B, Y], undefined, { cart: 2 })
  assert.match(describeQueue(s), /1: en röd dvärg/)
  assert.match(describeBoard(s), /Gruvvagnen är inne och rullar ut efter 2 drag\./)
  const out = selectViking(selectViking(s, 'v2'), 'v3')
  assert.match(describeBoard(out), /Gruvvagnen är ute och rullar in efter 2 drag\./)
  const s0 = createGame(stacks(['rb', '@y', 'br']), [Y, B, R, B, R])
  assert.match(describeMove(s0, selectViking(s0, 'v1'), 'v1'), /Ett ras täckte 2 skatter i ett drag\./)
})
