// 0.7 phase 3: Niflheim's three mechanics – the will-o'-wisp, the chain and the draug.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  createGame, selectViking, getSelectableVikings, validateLevelGraph, isAvailable, evaluateGameStatus,
  type GameState, type LootColor, type LevelLoot, type QueueEntry,
} from './engine.ts'
import { levels, stacks, startGame, withoutDanny, DRAUG, WILD } from './levels.ts'
import { bosses } from './bosses.ts'
import { solve, hint, winnable } from './solver.ts'
import { blockReason, findsNothing } from './feedback.ts'
import { mechanicsOf } from './intros.ts'
import { generate, evaluate, hashString, type Spec } from './generator.ts'
import { tierFor, mechanicsForTier, dailyLevel, type Tier } from './modes.ts'
import { say, setLang, t } from './i18n.ts'

const R: LootColor = 'red', B: LootColor = 'blue', Y: LootColor = 'yellow'
const pick = (s: GameState, ...ids: string[]) => ids.reduce(selectViking, s)
const item = (s: GameState, id: string) => s.loot.find(l => l.id === id)!
const types = (s: GameState) => s.events.map(e => e.type)

// --- Nothing old changes ----------------------------------------------------------------

test('regression: levels 1–60, the five bosses (and the old event finales) give the same solver numbers as in 0.6', () => {
  // [winning lines, losing lines, par], computed with the 0.6 engine before Niflheim was added.
  const v06 = [[1458, 0, 0], [6, 0, 0], [18, 0, 0], [122, 34, 1], [68, 83, 1], [256, 429, 2], [22, 28, 1], [52, 91, 1], [168, 360, 2], [104, 340, 2], [208, 1055, 1], [88, 419, 2], [54, 0, 0], [180, 210, 1], [18, 0, 0], [20, 33, 1], [18, 0, 1], [308, 722, 2], [18, 0, 0], [154, 331, 1], [18, 0, 0], [162, 324, 2], [366, 923, 1], [510, 3852, 0], [18, 0, 0], [74, 76, 2], [18, 0, 0], [42, 70, 2], [18, 0, 1], [276, 280, 2], [54, 0, 0], [4308, 6963, 1], [392, 892, 2], [224, 742, 2], [259, 969, 2], [1296, 9594, 3], [18, 0, 0], [136, 286, 1], [18, 0, 0], [670, 1175, 2], [10, 0, 0], [176, 349, 2], [54, 0, 0], [1484, 2890, 1], [264, 641, 1], [420, 1892, 2], [238, 1414, 2], [1786, 11332, 1], [18, 0, 0], [544, 895, 1], [18, 0, 1], [272, 759, 2], [98, 0, 1], [6956, 11169, 2], [908, 3383, 0], [5382, 19680, 1], [224, 1098, 2], [2826, 20732, 1], [1208, 8696, 1], [11182, 96708, 2], [124, 331, 1], [32, 130, 2], [78, 466, 5], [468, 2419, 1], [2764, 18598, 1], [216, 974, 2], [300, 929, 2], [1060, 3027, 1], [9168, 30150, 2]]
  const all = [...levels.slice(0, 60), ...bosses.filter(b => b.world < 5).map(b => b.level)]  // the event finales (the last four numbers) became bosses in 0.9
  assert.equal(all.length, v06.length - 4)
  all.forEach((l, i) => {
    const r = solve(startGame(withoutDanny(l))) // Danny Dingus joined twelve of these levels afterwards
    assert.deepEqual([r.winningLines, r.losingLines, r.minWaits], v06[i], l.name)
  })
})

test('regression: Dagens räd for tiers 0–4 is the same level as in 0.6', () => {
  const v06 = [1863985204, 3061277487, 3921316396, 2845650638, 3203418232]
  v06.forEach((h, tier) => {
    const l = dailyLevel('2026-12-03', tier as Tier)
    assert.equal(hashString(JSON.stringify([l.queue, l.loot, l.ships, l.raven, l.par])), h, `tier ${tier}`)
  })
})

// --- The will-o'-wisp -----------------------------------------------------------------

test("a will-o'-wisp switches colour at the end of every move; the viking sent meets the colour shown", () => {
  const loot: LevelLoot[] = [{ id: 'w', color: R, wisp: B }, { id: 'y1', color: Y }]
  const s0 = createGame(loot, [Y, B, R])
  assert.equal(item(s0, 'w').color, 'red')
  const s1 = selectViking(s0, 'v1') // yellow takes y1 and waits; then the wisp turns blue
  assert.deepEqual(s1.events.filter(e => e.type === 'flicker'), [{ type: 'flicker', lootId: 'w', color: 'blue' }])
  assert.equal(types(s1).at(-1), 'flicker', 'the switch is the last thing in the move')
  assert.equal(item(s1, 'w').color, 'blue')
  assert.equal(item(s1, 'w').wisp, 'red')
  const s2 = selectViking(s1, 'v2') // blue takes it
  assert.equal(s2.status, 'won')
  // Sent red at once it is red, so red takes it.
  assert.ok(item(selectViking(s0, 'v3'), 'w').collected)
})

test("a waiting viking takes a will-o'-wisp as soon as it switches to its colour", () => {
  const s0 = createGame([{ id: 'w', color: R, wisp: B }, { id: 'y1', color: Y }], [B, Y])
  const s1 = selectViking(s0, 'v1') // blue finds nothing red… then the wisp turns blue
  const order = s1.events.map(e => e.type === 'collect' ? `collect:${e.lootId}:${e.fromWaiting}` : e.type)
  assert.deepEqual(order, ['dispatch', 'wait', 'flicker', 'collect:w:true'])
  assert.deepEqual(s1.waiting.map(w => [w.id, w.collectedCount]), [['v1', 1]])
  assert.equal(selectViking(s1, 'v2').status, 'won')
})

test("Ylva takes a will-o'-wisp's current colour; a taken wisp keeps the colour it had (also for gates)", () => {
  const s = selectViking(createGame([{ id: 'w', color: R, wisp: B }, { id: 'b1', color: B }], [WILD, B]), 'v1')
  assert.ok(s.events.some(e => e.type === 'color' && e.color === 'red'))
  assert.equal(item(s, 'w').color, 'red')
  assert.ok(!s.events.some(e => e.type === 'flicker'), 'a taken wisp no longer switches')
  // The gate counts the wisp as the colour it was taken in.
  const g = selectViking(createGame([{ id: 'w', color: R, wisp: B }, { id: 'gate', color: R, gate: 1 }, { id: 'y', color: Y }], [R, Y]), 'v1')
  assert.ok(item(g, 'w').collected && item(g, 'gate').collected)
})

test("stacks: r/b is a will-o'-wisp; validation keeps wisps plain and two-coloured", () => {
  const l = stacks(['yr/b', 'b/y'])
  assert.equal(l[1].color, 'red'); assert.equal(l[1].wisp, 'blue')
  assert.equal(l[2].color, 'blue'); assert.equal(l[2].wisp, 'yellow')
  validateLevelGraph(l)
  for (const bad of ['r/r', 'R/b', 'r/', 's/b', '$/r']) assert.throws(() => stacks([bad, 'y']), undefined, bad)
  assert.throws(() => validateLevelGraph([{ id: 'w', color: R, wisp: R }]), /second colour/)
  assert.throws(() => validateLevelGraph([{ id: 'w', color: R, wisp: B, hits: 2 }]), /plain/)
  assert.throws(() => validateLevelGraph([{ id: 'w', color: R, wisp: B, hidden: true }]), /plain/)
  assert.throws(() => validateLevelGraph(stacks(['%1r/b', 'rr'])), /plain/)
})

test("tapping a will-o'-wisp says who can take it now and what it turns into", () => {
  const s = createGame([{ id: 'w', color: R, wisp: B }, { id: 'y', color: Y }], [Y])
  assert.deepEqual(blockReason(s, 'w'), { key: 'block.wisp', who: { kind: 'normal', color: 'red' }, colors: ['blue'] })
  setLang('sv')
  assert.equal(say(blockReason(s, 'w')!), `✨ Irrbloss – kan tas nu av ${t('who.normal', { c: t('colorA.red') })}. Efter nästa drag lyser det ${t('color.blue')}.`)
  setLang('en')
  assert.match(say(blockReason(s, 'w')!), /Will-o’-wisp/)
  setLang('sv')
})

// --- The chain ------------------------------------------------------------------------

test('a chained pair is taken together by one viking with two free slots', () => {
  const s = selectViking(createGame([{ id: 'a', color: R, chain: 'b' }, { id: 'b', color: R }, { id: 'r1', color: R }], [R, R]), 'v1')
  const order = s.events.map(e => (e.type === 'collect' ? `collect:${e.lootId}` : e.type))
  assert.deepEqual(order, ['dispatch', 'chain', 'collect:a', 'collect:b', 'return'])
  assert.deepEqual(s.events[1], { type: 'chain', vikingId: 'v1', lootId: 'a', partnerId: 'b' })
  assert.equal(item(s, 'b').chain, 'a', 'both ends know their partner')
  assert.ok(!item(s, 'r1').collected)
})

test('a viking with one free slot cannot take a chained pair', () => {
  const loot: LevelLoot[] = [{ id: 'r1', color: R }, { id: 'a', color: R, chain: 'b' }, { id: 'b', color: R }]
  const s1 = selectViking(createGame(loot, [R, R]), 'v1') // takes r1, then waits with one slot
  assert.ok(!item(s1, 'a').collected)
  assert.deepEqual(s1.waiting.map(w => [w.id, w.collectedCount]), [['v1', 1]])
  assert.equal(selectViking(s1, 'v2').status, 'won')
  // With nobody left to send, that waiter is stuck.
  const stuck = selectViking(createGame(loot, [R]), 'v1')
  assert.equal(stuck.status, 'lost')
  assert.equal(stuck.lossReason, 'stuck')
  assert.equal(evaluateGameStatus(stuck), 'lost')
})

test('both ends of a chain must be reachable', () => {
  const loot: LevelLoot[] = [{ id: 'a', color: R, chain: 'b' }, { id: 'b', color: R, blockedBy: ['y1'] }, { id: 'y1', color: Y }]
  const s0 = createGame(loot, [R, Y])
  assert.ok(!isAvailable(s0, item(s0, 'a')) && !isAvailable(s0, item(s0, 'b')))
  assert.deepEqual(blockReason(s0, 'a'), { key: 'block.chainPartner' })
  assert.deepEqual(blockReason(s0, 'b'), { key: 'block.under' })
  const s1 = selectViking(s0, 'v1')
  assert.deepEqual(types(s1), ['dispatch', 'wait'])
  const s2 = selectViking(s1, 'v2') // yellow frees b; the waiting red takes the pair
  assert.equal(s2.status, 'won')
  assert.ok(s2.events.some(e => e.type === 'chain' && e.vikingId === 'v1'))
  const free = createGame([{ id: 'a', color: R, chain: 'b' }, { id: 'b', color: R }], [R])
  assert.deepEqual(blockReason(free, 'a'), { key: 'block.chain', who: { kind: 'normal', color: 'red' } })
})

test('stacks: chained items pair up in reading order; validation keeps chains possible', () => {
  const l = stacks(['-rb', 'y-r', '-b', 'y-b'])
  const chainOf = (id: string) => l.find(x => x.id === id)!.chain
  assert.equal(chainOf('c1-1'), 'c2-2'); assert.equal(chainOf('c2-2'), 'c1-1')
  assert.equal(chainOf('c3-1'), 'c4-2'); assert.equal(chainOf('c4-2'), 'c3-1')
  validateLevelGraph(l)
  assert.throws(() => stacks(['-r', 'r']), /pairs/)
  assert.throws(() => stacks(['-R', '-r']), /plain/)
  assert.throws(() => validateLevelGraph(stacks(['-r', '-b'])), /one colour/)
  assert.throws(() => validateLevelGraph(stacks(['-r-r', 'b'])), /behind its partner/)
  // a needs c, c needs b, but a and b go together: never possible.
  assert.throws(() => validateLevelGraph([
    { id: 'a', color: R, chain: 'b', blockedBy: ['c'] }, { id: 'b', color: R }, { id: 'c', color: Y, blockedBy: ['b'] },
  ]), /cycle|behind/)
  assert.throws(() => validateLevelGraph([{ id: 'a', color: R, chain: 'b' }, { id: 'b', color: R, chain: 'c' }, { id: 'c', color: R }]), /twice/)
  assert.throws(() => validateLevelGraph([{ id: 'a', color: R, chain: 'x' }]), /unknown/)
})

// --- The draug ------------------------------------------------------------------------

test('the draug puts the most recently plundered item back; he carries nothing and takes no seat', () => {
  const loot: LevelLoot[] = [{ id: 'r1', color: R }, { id: 'r2', color: R }, { id: 'b1', color: B }]
  const s1 = selectViking(createGame(loot, [R, DRAUG, B, R]), 'v1')
  assert.deepEqual(s1.taken, ['r1', 'r2'])
  const s2 = selectViking(s1, 'v2')
  assert.deepEqual(s2.events, [
    { type: 'dispatch', vikingId: 'v2' }, { type: 'draug', vikingId: 'v2', lootIds: ['r2'] }, { type: 'return', vikingId: 'v2', fromWaiting: false },
  ])
  assert.ok(!item(s2, 'r2').collected && item(s2, 'r1').collected)
  assert.deepEqual(s2.taken, ['r1'])
  assert.equal(s2.waiting.length, 0)
  assert.equal(s2.waits, 0)
  assert.equal(pick(s2, 'v3', 'v4').status, 'won')
  assert.ok(!findsNothing(s1, 'v2'), 'the draug is never dimmed')
})

test('a waiting viking takes the item back at once – the draug can free a seat', () => {
  const loot: LevelLoot[] = [{ id: 'r1', color: R }, { id: 'r2', color: R, blockedBy: ['b1'] }, { id: 'b1', color: B }]
  const s1 = selectViking(createGame(loot, [R, DRAUG, B, R]), 'v1')
  assert.deepEqual(s1.waiting.map(w => [w.id, w.collectedCount]), [['v1', 1]])
  const s2 = selectViking(s1, 'v2')
  const order = s2.events.map(e => (e.type === 'collect' ? `collect:${e.lootId}:${e.fromWaiting}` : e.type))
  assert.deepEqual(order, ['dispatch', 'draug', 'return', 'collect:r1:true', 'return'])
  assert.equal(s2.waiting.length, 0)
  assert.ok(item(s2, 'r1').collected)
})

test('the draug puts a whole chain back, and a tide item back at the front of its pile', () => {
  const chain = selectViking(selectViking(createGame([{ id: 'a', color: R, chain: 'b' }, { id: 'b', color: R }, { id: 'y1', color: Y }], [R, DRAUG, R, Y]), 'v1'), 'v2')
  assert.deepEqual(chain.events.find(e => e.type === 'draug'), { type: 'draug', vikingId: 'v2', lootIds: ['a', 'b'] })
  assert.ok(!item(chain, 'a').collected && !item(chain, 'b').collected)
  assert.ok(isAvailable(chain, item(chain, 'a')))
  const tide = startGame({ loot: stacks(['b', '≈rb']), queue: [B, DRAUG, R, B] })
  const t1 = selectViking(tide, 'v1') // takes c1-1 and the tide's front c2-2
  assert.deepEqual(t1.tides, [['c2-1']])
  const t2 = selectViking(t1, 'v2')
  assert.deepEqual(t2.tides, [['c2-1', 'c2-2']])
  assert.ok(isAvailable(t2, item(t2, 'c2-2')) && !isAvailable(t2, item(t2, 'c2-1')))
})

test('a draug sent before anything is taken does nothing; draugar cannot be used with cages', () => {
  const s = selectViking(createGame([{ id: 'r1', color: R }], [DRAUG, R]), 'v1')
  assert.deepEqual(types(s), ['dispatch', 'draug', 'return'])
  assert.deepEqual(s.events[1], { type: 'draug', vikingId: 'v1', lootIds: [] })
  assert.equal(s.status, 'playing')
  assert.throws(() => validateLevelGraph([{ id: 'c', color: R, cage: B }], undefined, [DRAUG, R]), /cages/)
  validateLevelGraph([{ id: 'c', color: R }], undefined, [DRAUG, R])
  // A valkyrie with only a draug has nobody to lift.
  assert.throws(() => validateLevelGraph([{ id: 'r', color: R }], undefined, [{ kind: 'valkyrie' }, DRAUG]), /vikings to lift/)
  setLang('sv')
  assert.equal(t('who.draug'), 'draugen')
})

// --- The solver ------------------------------------------------------------------------

/** Every line counted without a memo, to check the solver's memo keys. */
function brute(s: GameState): [number, number] {
  if (s.status === 'won') return [1, 0]
  if (s.status === 'lost') return [0, 1]
  let w = 0, l = 0
  for (const v of getSelectableVikings(s)) { const [a, b] = brute(selectViking(s, v.id)); w += a; l += b }
  return [w, l]
}

test('the solver counts the same lines as a search without a memo', () => {
  const cases: { loot: string[]; queue: QueueEntry[] }[] = [
    { loot: ['r/by', 'b/ry', 'rb'], queue: [R, B, Y, B] },
    { loot: ['-rb', 'y-r', 'by'], queue: [R, B, Y, B, Y] },
    { loot: ['rby', 'bry'], queue: [R, B, DRAUG, Y, R, DRAUG, B, Y] },
    { loot: ['r/b-y', 'b-y', 'ry'], queue: [Y, DRAUG, R, B, R, Y] },
  ]
  for (const c of cases) {
    const loot = stacks(c.loot)
    validateLevelGraph(loot, undefined, c.queue)
    const s = startGame({ loot, queue: c.queue })
    const r = solve(s)
    assert.deepEqual([r.winningLines, r.losingLines], brute(s), c.loot.join(' '))
    assert.equal(winnable(s), r.winnable)
    if (r.winnable) {
      assert.equal(r.winPath!.reduce(selectViking, s).status, 'won')
      const h = hint(s)
      assert.ok(h && getSelectableVikings(s).some(v => v.id === h))
    }
  }
})

// --- Levels, generator and modes ------------------------------------------------------

test("mechanicsOf finds will-o'-wisps, chains and the draug", () => {
  const l = { name: '', hint: '', par: 0, loot: stacks(['r/b-y', '-yb']), queue: [R, DRAUG, B, Y] }
  assert.deepEqual(mechanicsOf(l), ['wisp', 'chain', 'draug'])
})

test("the generator makes winnable levels with will-o'-wisps, chains and draugar", () => {
  const specs: Spec[] = [
    { heights: [3, 3, 4], min: 0.05, max: 0.95, wisps: 2 },
    { heights: [3, 3, 4], min: 0.05, max: 0.95, chains: 1 },
    { heights: [3, 3, 4], min: 0.05, max: 0.95, draugs: 1 },
  ]
  for (const spec of specs) {
    const f = generate(spec, 7, 1500)
    assert.ok(f, JSON.stringify(spec))
    const text = f.columns.join(' ')
    if (spec.wisps) assert.equal((text.match(/\//g) ?? []).length, 2)
    if (spec.chains) assert.equal((text.match(/-/g) ?? []).length, 2)
    if (spec.draugs) {
      const at = f.queue.findIndex(q => typeof q !== 'string' && q.kind === 'draug')
      assert.ok(at >= 3, 'the draug is not among the first three')
    }
    assert.equal(typeof evaluate(spec, f), 'object', 'found levels pass their own check')
  }
})

test('tier 5 (Niflheim completed) brings the new mechanics to the generated raids', () => {
  assert.equal(tierFor([true, true, true, true, true]), 4)
  assert.equal(tierFor([true, true, true, true, true, true]), 5)
  assert.deepEqual(mechanicsForTier(5).slice(-3), ['wisp', 'chain', 'draug'])
  for (const day of ['2026-12-03', '2027-03-14']) {
    const l = dailyLevel(day, 5)
    assert.ok(solve(startGame(l)).winnable, day)
    for (const m of mechanicsOf(l)) assert.ok(mechanicsForTier(5).includes(m), `${day}: ${m}`)
  }
})
