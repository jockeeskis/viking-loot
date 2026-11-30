import { test } from 'node:test'
import assert from 'node:assert/strict'
import { THEMES, WORLD_THEMES } from './sfx.ts'
import { worlds } from './levels.ts'

test('every theme is 8 bars long and every world has one', () => {
  for (const [id, th] of Object.entries(THEMES)) {
    assert.equal(th.melody.length, 32, `${id} melody`)
    assert.equal(th.bass.length, 8, `${id} bass`)
    assert.ok(th.bpm >= 60 && th.bpm <= 160, `${id} tempo`)
    assert.ok(th.melody.every(m => m === 0 || (m >= 48 && m <= 96)), `${id} notes in range`)
    assert.ok(th.melody.some(m => m > 0), `${id} has notes`)
  }
  assert.ok(WORLD_THEMES.length >= worlds.length, 'a theme for each world')
  assert.equal(new Set(WORLD_THEMES).size, WORLD_THEMES.length, 'the worlds sound different')
})
