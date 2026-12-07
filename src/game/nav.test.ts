// 0.8 phase 1: tabs, the map one world at a time and the sail between levels.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TABS, isTab, worldOfLevel, mapWorldFor, swipeStep, stepWorld, wipeFor } from './nav.ts'
import { worlds } from './levels.ts'
import { t, setLang } from './i18n.ts'

test('four tabs, each with a name in both languages', () => {
  assert.deepEqual(TABS.map(x => x.id), ['raid', 'map', 'village', 'yard'])
  for (const lang of ['sv', 'en'] as const) {
    setLang(lang)
    for (const { id } of TABS) assert.notEqual(t(`tab.${id}`), `tab.${id}`, `${lang}: tab.${id}`)
  }
  setLang('sv')
  assert.ok(isTab('map'))
  assert.ok(!isTab('shop') && !isTab(undefined) && !isTab(null))
})

test('the map opens on the world being played, otherwise on the furthest one open', () => {
  assert.equal(worldOfLevel(worlds, 0), 0)
  assert.equal(worldOfLevel(worlds, 11), 0)
  assert.equal(worldOfLevel(worlds, 12), 1)
  assert.equal(worldOfLevel(worlds, worlds.at(-1)!.last), worlds.length - 1)
  assert.equal(worldOfLevel(worlds, 9999), 0, 'outside the map: the first world')
  const at = { mode: 'campaign', current: 30, bossWorld: 0, unlocked: 61 }
  assert.equal(mapWorldFor(worlds, at), 2, 'Isriket, where level 31 is')
  assert.equal(mapWorldFor(worlds, { ...at, mode: 'boss', bossWorld: 4 }), 4)
  assert.equal(mapWorldFor(worlds, { ...at, mode: 'daily' }), 5, 'Niflheim, the furthest open')
  assert.equal(mapWorldFor(worlds, { ...at, mode: 'endless', unlocked: 0 }), 0)
})

test('a swipe changes world only when it is clearly sideways and long enough', () => {
  assert.equal(swipeStep(-80, 5), 1, 'finger to the left: the next world')
  assert.equal(swipeStep(80, -10), -1)
  assert.equal(swipeStep(-30, 0), 0, 'too short')
  assert.equal(swipeStep(-80, 70), 0, 'mostly a scroll')
  assert.equal(stepWorld(0, -1, 6), 0)
  assert.equal(stepWorld(5, 1, 6), 5)
  assert.equal(stepWorld(2, 3, 6), 5)
})

test('the sail: longer with the ship for a new world, only a fade with less motion, none at the very start', () => {
  const base = { reduced: false, first: false, title: '13. Fjordens port', newWorld: null }
  assert.deepEqual(wipeFor(base), { kind: 'level', title: base.title, world: null, ms: 750 })
  const w = wipeFor({ ...base, newWorld: 'Fjordarna' })!
  assert.equal(w.kind, 'world'); assert.equal(w.world, 'Fjordarna'); assert.ok(w.ms > 750)
  const calm = wipeFor({ ...base, reduced: true, newWorld: 'Fjordarna' })!
  assert.equal(calm.kind, 'fade'); assert.ok(calm.ms <= 300)
  assert.equal(wipeFor({ ...base, first: true }), null)
})
