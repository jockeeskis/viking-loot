import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SV, EN, DATA_EN, t, tn, tr, setLang, getLang, levelName, levelHint, dayLabel } from './i18n.ts'
import { LEVEL_EN } from './levelTexts.ts'
import { levels, worlds } from './levels.ts'
import { INTROS } from './intros.ts'
import { ACHIEVEMENTS, SHIPS } from './achievements.ts'
import { parseSettings, defaultSettings } from './settings.ts'
import { STORY } from './story.ts'
import { bosses } from './bosses.ts'
import { BOSS_EN } from './levelTexts.ts'
import { COSMETICS } from './cosmetics.ts'
import { RELICS } from './relics.ts'
import { EVENTS } from './events.ts'

test('Swedish and English have the same UI texts, none empty', () => {
  assert.deepEqual(Object.keys(EN).sort(), Object.keys(SV).sort())
  for (const [k, v] of [...Object.entries(SV), ...Object.entries(EN)]) assert.ok(v.trim(), `${k} is empty`)
  // The same placeholders on both sides.
  const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join(',')
  for (const k of Object.keys(SV)) assert.equal(holes(EN[k]), holes(SV[k]), `placeholders of ${k}`)
  for (let i = 0; i < worlds.length; i++) assert.ok(SV[`world.${i}`] && EN[`world.${i}`], `world ${i} has a name`)
})

test('every level, intro, achievement and ship has an English text', () => {
  assert.equal(LEVEL_EN.length, levels.length)
  for (const l of LEVEL_EN) assert.ok(l.name && l.hint)
  for (const m of Object.keys(INTROS)) for (const f of ['title', 'text']) assert.ok(DATA_EN[`intro.${m}.${f}`], `intro ${m} ${f}`)
  for (const a of ACHIEVEMENTS) for (const f of ['title', 'text']) assert.ok(DATA_EN[`ach.${a.id}.${f}`], `achievement ${a.id} ${f}`)
  for (const s of SHIPS) for (const f of ['name', 'text']) assert.ok(DATA_EN[`ship.${s.id}.${f}`], `ship ${s.id} ${f}`)
  assert.equal(BOSS_EN.length, bosses.length)
  for (const b of BOSS_EN) assert.ok(b.name && b.hint)
  for (const c of COSMETICS) for (const f of ['name', 'text']) assert.ok(DATA_EN[`cos.${c.id}.${f}`], `cosmetic ${c.id} ${f}`)
  for (const r of RELICS) for (const f of ['name', 'text']) assert.ok(DATA_EN[`relic.${r.id}.${f}`], `relic ${r.id} ${f}`)
  for (const r of RELICS) if (r.source.kind === 'event') assert.ok(SV[`event.${r.source.id}`] && EN[`event.${r.source.id}`], `event ${r.source.id}`)
  for (const e of EVENTS) assert.ok(DATA_EN[`event.${e.id}.finale`] && DATA_EN[`event.${e.id}.finaleHint`] && SV[`event.${e.id}`] && EN[`event.${e.id}`], `event ${e.id}`)
})

test('every story card has both languages on every page', () => {
  assert.equal(new Set(STORY.map(c => c.id)).size, STORY.length)
  for (const c of STORY) {
    assert.ok(c.title.sv && c.title.en, c.id)
    assert.ok(c.pages.length >= 1 && c.pages.length <= 4, `${c.id} has 1–4 pages`)
    for (const p of c.pages) assert.ok(p.sv.trim() && p.en.trim(), c.id)
  }
  for (const b of bosses) for (const when of ['before', 'after']) assert.ok(STORY.some(c => c.id === `boss-${b.world}-${when}`), `boss ${b.id} ${when}`)
})

test('texts follow the chosen language and fill in their parameters', () => {
  const before = getLang()
  setLang('sv')
  assert.equal(t('endless.won', { n: 3 }), '🏆 Runda 3 klarad!')
  assert.equal(tn('waits', 1), '1 väntning')
  assert.equal(tn('waits', 2), '2 väntningar')
  assert.equal(levelName(0), 'Kustbyn')
  assert.equal(tr('Hej', 'ship.ormen.name'), 'Hej')
  assert.equal(dayLabel('2026-05-03'), '3 maj')
  setLang('en')
  assert.equal(t('endless.won', { n: 3 }), '🏆 Round 3 cleared!')
  assert.equal(tn('waits', 1), '1 wait')
  assert.equal(levelName(0), 'Coast Village')
  assert.equal(levelHint(24), LEVEL_EN[24].hint)
  assert.equal(tr('Hej', 'ship.ormen.name'), 'The Serpent')
  assert.equal(dayLabel('2026-05-03'), '3 May')
  assert.equal(t('no.such.key'), 'no.such.key', 'a missing text shows its key')
  setLang(before)
})

test('settings tolerate junk', () => {
  assert.deepEqual(parseSettings(null), defaultSettings())
  assert.deepEqual(parseSettings('{bad'), defaultSettings())
  assert.deepEqual(parseSettings(JSON.stringify({ vibration: false, colorMarks: true, lang: 'en' })), { ...defaultSettings(), vibration: false, colorMarks: true, lang: 'en' })
  // 0.6: motion and battery saver; old saves follow the phone for motion.
  assert.deepEqual(parseSettings(JSON.stringify({ reducedMotion: true, batterySaver: true })), { ...defaultSettings(), reducedMotion: true, batterySaver: true })
  assert.equal(parseSettings(JSON.stringify({ reducedMotion: 'x', batterySaver: 1 })).reducedMotion, null)
  assert.deepEqual(parseSettings(JSON.stringify({ vibration: 'yes', lang: 'fi' })), defaultSettings())
  // 0.9: the text size; anything else is normal text.
  assert.equal(parseSettings(JSON.stringify({ textSize: 2 })).textSize, 2)
  assert.equal(parseSettings(JSON.stringify({ textSize: 5 })).textSize, 0)
})
