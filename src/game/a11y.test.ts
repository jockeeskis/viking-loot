// 0.9: what the screen reader hears.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { describeStart, describeMove, describeQueue, describeBoard, describeUndo } from './a11y.ts'
import { levels, startGame } from './levels.ts'
import { selectViking, type GameState } from './engine.ts'
import { solve } from './solver.ts'
import { setLang } from './i18n.ts'

test('a raid starts with its name, the board, the three choices and the keys', () => {
  setLang('sv')
  const s = startGame(levels[0])
  const text = describeStart(s, 'Kustbyn')
  assert.match(text, /^Kustbyn\. /)
  assert.match(text, /skatter kvar\./)
  assert.match(text, /Kan väljas: 1: en \S+ viking, 2: /)
  assert.match(text, /På skeppet väntar 0 av 3\./)
  assert.match(text, /Välj viking med 1, 2 eller 3/)
  assert.equal(describeQueue({ ...s, queue: [] }), 'Kön är tom.')
})

test('every move of a won raid is told, and the last one says it is won', () => {
  setLang('sv')
  for (const i of [0, 5, 30, 75]) {
    const path = solve(startGame(levels[i])).winPath!
    let s: GameState = startGame(levels[i])
    let last = ''
    for (const id of path) {
      const after = selectViking(s, id)
      last = describeMove(s, after, id)
      assert.match(last, /^Du skickade /, `level ${i + 1}`)
      assert.ok(!/\{|undefined|NaN/.test(last), `no gaps: ${last}`)
      s = after
    }
    assert.match(last, /Räden är vunnen!$/, `level ${i + 1}`)
  }
})

test('a loss says why, and undo tells the board again', () => {
  setLang('sv')
  // The solver's own way to lose a harder level.
  const i = levels.findIndex(l => solve(startGame(l)).lossPath)
  let s: GameState = startGame(levels[i])
  let text = ''
  for (const id of solve(s).lossPath!) {
    const after = selectViking(s, id)
    text = describeMove(s, after, id)
    s = after
  }
  assert.equal(s.status, 'lost')
  assert.match(text, /Räden är förlorad\. /)
  assert.match(describeUndo(startGame(levels[0])), /^Draget ångrades\. /)
})

test('English and gold loot', () => {
  setLang('en')
  const s = startGame(levels[0])
  assert.match(describeBoard(s), /loot left\. Within reach now: /)
  const gold = { ...s, loot: s.loot.map((l, i) => (i === 0 ? { ...l, gold: true } : l)) }
  assert.match(describeBoard(gold), /gold/)
  assert.match(describeStart(s, 'The coast'), /Choose a viking with 1, 2 or 3/)
  setLang('sv')
})

test('a hint names the key and the viking', async () => {
  setLang('sv')
  const { describeHint } = await import('./a11y.ts')
  const s = startGame(levels[0])
  assert.match(describeHint(s, s.queue[1].id), /^Tips: välj 2, en \S+ viking\.$/)
  assert.equal(describeHint(s, 'nobody'), '')
})
