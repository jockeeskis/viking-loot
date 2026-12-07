// 0.8 phase 2: sharing Dagens räd and installing the app.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dailyShareText, shareText, isIos, offerIosGuide } from './share.ts'
import { t, tn, setLang } from './i18n.ts'

const r = { day: '2027-01-14', stars: 2, moves: 9, waits: 1, streak: 5, url: 'https://example.org/viking-loot/' }

test('the share text: day, stars, moves, waits, streak and the link – the same for the same result', () => {
  setLang('sv')
  const text = dailyShareText(t, tn, r)
  assert.equal(text, dailyShareText(t, tn, { ...r }))
  const lines = text.split('\n')
  assert.equal(lines.length, 4)
  assert.ok(lines[0].includes('2027-01-14') && lines[0].includes('Viking Loot'))
  assert.ok(lines[1].startsWith('⭐⭐☆'))
  assert.ok(lines[1].includes('9') && lines[1].includes('1'))
  assert.ok(lines[2].includes('5'))
  assert.equal(lines[3], r.url)
  assert.ok(!dailyShareText(t, tn, { ...r, streak: 0, url: '' }).includes('🔥'), 'no streak line without a streak')
  assert.ok(dailyShareText(t, tn, { ...r, stars: 3 }).includes('⭐⭐⭐'))
  setLang('en')
  assert.ok(dailyShareText(t, tn, r).includes('moves'))
  setLang('sv')
})

test('the share text says nothing about the solution', () => {
  const text = dailyShareText(t, tn, r)
  for (const word of ['röd', 'blå', 'gul', 'red', 'blue', 'v1', 'v2']) assert.ok(!text.toLowerCase().includes(word), word)
})

test('sharing uses the share sheet, falls back to the clipboard, and a cancel is quiet', async () => {
  const got: string[] = []
  assert.equal(await shareText('x', { share: async d => { got.push(d.text) } }), 'shared')
  assert.deepEqual(got, ['x'])
  const abort = Object.assign(new Error('no'), { name: 'AbortError' })
  assert.equal(await shareText('x', { share: async () => { throw abort }, clipboard: { writeText: async () => {} } }), 'cancelled')
  assert.equal(await shareText('x', { share: async () => { throw new Error('NotAllowed') }, clipboard: { writeText: async t => { got.push(t) } } }), 'copied')
  assert.equal(await shareText('y', { clipboard: { writeText: async t => { got.push(t) } } }), 'copied')
  assert.deepEqual(got, ['x', 'x', 'y'])
  assert.equal(await shareText('z', {}), 'failed')
  assert.equal(await shareText('z', { clipboard: { writeText: async () => { throw new Error('denied') } } }), 'failed')
})

test('the iPhone guide: only on iOS in the browser, once, after the first win', () => {
  assert.ok(isIos('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)'))
  assert.ok(isIos('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)', 'MacIntel', 5), 'an iPad')
  assert.ok(!isIos('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)', 'MacIntel', 0), 'a Mac')
  assert.ok(!isIos('Mozilla/5.0 (Linux; Android 14)', 'Linux armv8l', 5))
  const o = { ios: true, standalone: false, seen: false, raidsWon: 1 }
  assert.ok(offerIosGuide(o))
  assert.ok(!offerIosGuide({ ...o, standalone: true }))
  assert.ok(!offerIosGuide({ ...o, seen: true }))
  assert.ok(!offerIosGuide({ ...o, raidsWon: 0 }))
  assert.ok(!offerIosGuide({ ...o, ios: false }))
})
