// 0.9: moving the save as a file or a code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeBackup, backupCode, backupFile, backupFileName, parseBackup, collectSave, storageWrites } from './backup.ts'
import { PROGRESS_KEY, LEGACY_KEY } from './progress.ts'
import { META_KEY } from './achievements.ts'
import { MODES_KEY } from './modes.ts'
import { QUESTS_KEY } from './quests.ts'
import { VILLAGE_KEY } from './village.ts'
import { SETTINGS_KEY } from './settings.ts'
import { MUTE_KEY, MUSIC_KEY } from './sfx.ts'

// A player from 0.8: Kusten and Fjordarna won, one boss, two crowns, some village seen, English and no music.
const store: Record<string, string> = {
  [PROGRESS_KEY]: JSON.stringify({ unlocked: 24, stars: Array.from({ length: 24 }, () => 3), seenIntros: ['house'], bossStars: [3, 2], seenStory: ['start'], heroCrowns: [0, 1] }),
  [META_KEY]: JSON.stringify({ stats: { raidsWon: 30, lootTaken: 320, perfectRaids: 20, chestsOpened: 4, cleanWins: 9, dailyWins: 3, kegsBlown: 2 }, unlocked: { 'loot-100': '2026-12-01' }, ship: 'ormen', migrated: true }),
  [MODES_KEY]: JSON.stringify({ daily: { results: { '2026-12-10': 3 }, lastWon: '2026-12-10', streak: 1, bestStreak: 2 }, events: { 'midvinterblot-2026': [3, 2, 0, 0, 0, 0] } }),
  [QUESTS_KEY]: JSON.stringify({ day: '2026-12-10', tier: 1, runes: 7, opened: 0 }),
  [VILLAGE_KEY]: JSON.stringify({ seen: { longhouse: 2, harbour: 1 } }),
  [SETTINGS_KEY]: JSON.stringify({ vibration: false, colorMarks: true, lang: 'en', reducedMotion: true, batterySaver: false }),
  [MUTE_KEY]: '0',
  [MUSIC_KEY]: '0',
}
const read = (s: Record<string, string>) => (k: string) => s[k] ?? null

test('a code and a file both load back exactly the same save', () => {
  const b = makeBackup(read(store), '0.9.0', '2026-12-14')
  for (const text of [backupCode(b), backupFile(b)]) {
    const r = parseBackup(text)
    assert.ok(r.ok, `parsed: ${r.ok ? '' : r.error}`)
    assert.deepEqual(r.backup.data, collectSave(read(store)))
    // Writing it to an empty phone and reading it again gives the same save once more.
    assert.deepEqual(collectSave(read(r.writes)), b.data)
    assert.deepEqual(r.removes, [LEGACY_KEY])
  }
  assert.equal(backupFileName(b), 'viking-loot-2026-12-14.json')
  assert.ok(backupCode(b).startsWith('VL1.'))
})

test('the summary tells the player what they are about to load', () => {
  const r = parseBackup(backupCode(makeBackup(read(store), '0.9.0', '2026-12-14')))
  assert.ok(r.ok)
  assert.deepEqual(r.summary, { made: '2026-12-14', version: '0.9.0', stars: 77, levels: 24, worlds: 2, bosses: 2, crowns: 2, ships: 3, buildings: 2 })
})

test('a code survives spaces and line breaks from copying', () => {
  const code = backupCode(makeBackup(read(store), '0.9.0', '2026-12-14'))
  const broken = `  ${code.slice(0, 40)}\n${code.slice(40, 90)} ${code.slice(90)}\n`
  assert.ok(parseBackup(broken).ok)
})

test('a changed, broken or foreign backup is refused', () => {
  const b = makeBackup(read(store), '0.9.0', '2026-12-14')
  const code = backupCode(b)
  const i = 30
  const changed = code.slice(0, i) + (code[i] === 'A' ? 'B' : 'A') + code.slice(i + 1)
  assert.deepEqual(parseBackup(changed), { ok: false, error: 'checksum' })
  assert.deepEqual(parseBackup(''), { ok: false, error: 'empty' })
  assert.deepEqual(parseBackup('hello'), { ok: false, error: 'format' })
  assert.deepEqual(parseBackup('VL1.abc'), { ok: false, error: 'format' })
  assert.deepEqual(parseBackup('{"app":'), { ok: false, error: 'format' })
  // A file where someone raised the stars by hand no longer matches its checksum.
  const file = JSON.parse(backupFile(b))
  file.data.progress.stars[0] = 3
  file.data.meta.stats.lootTaken = 99999
  assert.deepEqual(parseBackup(JSON.stringify(file)), { ok: false, error: 'checksum' })
  // Another app, and a backup from a newer version of the format.
  const other = { ...b, app: 'other' }
  assert.deepEqual(parseBackup(JSON.stringify({ ...other, sum: undefined })), { ok: false, error: 'checksum' })
  assert.deepEqual(parseBackup(backupCode(other as never)), { ok: false, error: 'app' })
  assert.deepEqual(parseBackup(backupCode({ ...b, v: 2 })), { ok: false, error: 'newer' })
})

test('junk inside a valid backup is cleaned like a normal start cleans it', () => {
  const b = makeBackup(read(store), '0.9.0', '2026-12-14')
  const dirty = { ...b, data: { ...b.data, progress: { ...b.data.progress, stars: [3, 9, 'x'] }, village: { seen: { longhouse: 7, nope: 1 } }, settings: 'x' } }
  const r = parseBackup(backupCode(dirty as never))
  assert.ok(r.ok)
  assert.deepEqual(r.backup.data.progress.stars, [3, 3, 0])
  assert.deepEqual(r.backup.data.village.seen, { longhouse: 3 })
  assert.equal(r.backup.data.settings.lang, null)
})

test('an empty phone and a 0.2 save can be exported too', () => {
  const empty = makeBackup(read({}), '0.9.0', '2026-12-14')
  const r = parseBackup(backupCode(empty))
  assert.ok(r.ok)
  assert.equal(r.summary.levels, 0)
  assert.equal(r.backup.data.sound.music, true)
  // 0.2 only stored how far the player had come; the backup carries it in the 0.3 format.
  const old = makeBackup(read({ [LEGACY_KEY]: '5' }), '0.9.0', '2026-12-14')
  assert.deepEqual(old.data.progress.stars, [1, 1, 1, 1, 1])
  assert.equal(storageWrites(old.data)[PROGRESS_KEY], JSON.stringify(old.data.progress))
})
