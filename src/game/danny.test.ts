// 0.7: Danny Dingus – plays himself as soon as he reaches the front three and swaps the 🔀 pairs.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  createGame, selectViking, getSelectableVikings, validateLevelGraph,
  type GameState, type LootColor, type LevelLoot, type QueueEntry,
} from './engine.ts'
import { levels, stacks, startGame, withoutDanny, DANNY } from './levels.ts'
import { solve, hint, winnable } from './solver.ts'
import { blockReason } from './feedback.ts'
import { mechanicsOf } from './intros.ts'
import { worlds } from './levels.ts'

const R: LootColor = 'red', B: LootColor = 'blue', Y: LootColor = 'yellow'
const item = (s: GameState, id: string) => s.loot.find(l => l.id === id)!

test('Danny plays himself at the end of the move that brings him to the front three – free and never picked', () => {
  const loot: LevelLoot[] = [{ id: 'a', color: R, swap: 'b' }, { id: 'b', color: B }, { id: 'y', color: Y }, { id: 'r', color: R }]
  const s0 = createGame(loot, [Y, R, B, DANNY, R])
  assert.equal(item(s0, 'b').swap, 'a', 'both ends know their partner')
  assert.ok(getSelectableVikings(s0).every(v => v.kind !== 'danny'))
  const s1 = selectViking(s0, 'v1') // yellow takes y; now Danny stands third
  assert.deepEqual(s1.events.at(-1), { type: 'danny', vikingId: 'v4', pairs: [['a', 'b']] })
  assert.equal(item(s1, 'a').color, 'blue')
  assert.equal(item(s1, 'b').color, 'red')
  assert.equal(s1.moves, 1, 'his swap is not a move')
  assert.ok(!s1.queue.some(v => v.kind === 'danny'), 'he leaves')
  assert.deepEqual(getSelectableVikings(s1).map(v => v.id), ['v2', 'v3', 'v5'])
})

test('a pair with a treasure already taken is not swapped', () => {
  const loot: LevelLoot[] = [{ id: 'a', color: R, swap: 'b' }, { id: 'b', color: B }, { id: 'y', color: Y }]
  const s1 = selectViking(createGame(loot, [B, Y, R, DANNY, R]), 'v1') // blue takes b, Danny comes forward
  assert.deepEqual(s1.events.find(e => e.type === 'danny'), { type: 'danny', vikingId: 'v4', pairs: [] })
  assert.equal(item(s1, 'a').color, 'red')
})

test('a waiting viking takes what Danny moved to it at once', () => {
  const loot: LevelLoot[] = [{ id: 'a', color: R, swap: 'c' }, { id: 'c', color: B, blockedBy: ['y1'] }, { id: 'y1', color: Y }]
  const s1 = selectViking(createGame(loot, [B, Y, R, DANNY]), 'v1')
  const order = s1.events.map(e => (e.type === 'collect' ? `collect:${e.lootId}:${e.fromWaiting}` : e.type))
  assert.deepEqual(order, ['dispatch', 'wait', 'danny', 'collect:a:true'])
  assert.equal(item(s1, 'c').color, 'red')
})

test('Danny does nothing when the move already won the raid', () => {
  const loot: LevelLoot[] = [{ id: 'a', color: R, swap: 'b' }, { id: 'b', color: B }]
  const s = [R, B].reduce((st, _c, i) => selectViking(st, `v${i + 1}`), createGame(loot, [R, B, Y, DANNY]))
  assert.equal(s.status, 'won')
  assert.ok(!s.events.some(e => e.type === 'danny'))
})

test('stacks: ^ marks a swap item; pairs form in reading order; validation keeps Danny sensible', () => {
  const l = stacks(['^rb', 'y^b', '^yb', 'r^r'])
  const swapOf = (id: string) => l.find(x => x.id === id)!.swap
  assert.equal(swapOf('c1-1'), 'c2-2'); assert.equal(swapOf('c3-1'), 'c4-2')
  validateLevelGraph(l, undefined, [R, B, Y, DANNY, R, B])
  assert.throws(() => stacks(['^r', 'b']), /pairs/)
  assert.throws(() => validateLevelGraph(stacks(['^r', '^r']), undefined, [R, R, B, DANNY]), /same colour/)
  assert.throws(() => validateLevelGraph(stacks(['^R', '^b']), undefined, [R, R, B, DANNY]), /plain/)
  assert.throws(() => validateLevelGraph(stacks(['^?bb', '^r']), undefined, [R, R, B, DANNY]), /plain/)
  assert.throws(() => validateLevelGraph(stacks(['^r', '^b']), undefined, [R, DANNY, B, B]), /front three/)
  assert.throws(() => validateLevelGraph(stacks(['^r', '^b']), undefined, [R, B, Y]), /need Danny/)
  assert.throws(() => validateLevelGraph(stacks(['rb']), undefined, [R, B, Y, DANNY]), /needs swap pairs/)
  assert.throws(() => validateLevelGraph(stacks(['^r', '^b']), undefined, [R, B, Y, DANNY, DANNY]), /Only one/)
  assert.throws(() => validateLevelGraph(stacks(['^r^b', '^y^b', '^rb']), undefined, [R, B, Y, DANNY]), /pairs|at most two/)
})

test('tapping a 🔀 treasure says Danny will swap it; mechanicsOf finds him', () => {
  const s = createGame([{ id: 'a', color: R, swap: 'b' }, { id: 'b', color: B }, { id: 'y', color: Y }], [Y, R, B, DANNY])
  assert.deepEqual(blockReason(s, 'a'), { key: 'block.swap' })
  const after = selectViking(s, 'v1')
  assert.notDeepEqual(blockReason(after, 'a'), { key: 'block.swap' }, 'no badge once he has swapped')
  assert.deepEqual(mechanicsOf({ name: '', hint: '', par: 0, loot: stacks(['^rb', '^b']), queue: [R, B, B, DANNY] }), ['danny'])
})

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
    { loot: ['^rby', 'b^yr', 'ry'], queue: [R, B, Y, R, DANNY, B, Y] },
    { loot: ['^rb^y', 'y^br', '^yr'], queue: [B, R, Y, DANNY, R, B, Y] },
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
      assert.ok(getSelectableVikings(s).some(v => v.id === hint(s)))
    }
  }
})

test('Danny visits two levels in every world, and he matters there', () => {
  const withDanny = levels.map((l, i) => ({ l, i })).filter(({ l }) => l.queue.some(q => typeof q !== 'string' && q.kind === 'danny'))
  for (const w of worlds) assert.equal(withDanny.filter(({ i }) => i >= w.first && i <= w.last).length, 2, w.name)
  for (const { l, i } of withDanny) {
    assert.notEqual(i, worlds.find(w => i >= w.first && i <= w.last)!.last, `${l.name} is not a finale`)
    const a = solve(startGame(l)), b = solve(startGame(withoutDanny(l)))
    const rate = (r: typeof a) => r.winningLines / (r.winningLines + r.losingLines)
    assert.ok(Math.abs(rate(a) - rate(b)) / rate(b) >= 0.1 || a.minWaits !== b.minWaits, `${l.name}: Danny changes the raid`)
  }
})
